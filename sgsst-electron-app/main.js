// main.js - Proceso principal de la aplicación Electron

const { app, BrowserWindow, ipcMain, dialog, shell, nativeTheme, Menu } = require('electron');

// 📦707-fix24 (2026-08-14) — AUMID debe setearse ANTES del primer BrowserWindow
// para que Windows registre el ícono K+AIR en la taskbar y en la esquina
// de la ventana. Sin esto, Windows usa el AUMID default de Electron y
// muestra un ícono genérico (esquina borrosa + taskbar equivocado).
// El AUMID debe coincidir con el `appUserModelId` del shortcut (.lnk)
// y con el `appId` de electron-builder.
app.setAppUserModelId('com.jrfsoluciones.sgsst');
const path = require('path');
const fsp = require('fs').promises;
const fs = require('fs');           // Para operaciones síncronas
const fsSync = require('fs');       // Para operaciones síncronas
const { exec, spawn, execFile } = require('child_process'); // Asegúrate de incluir execFile
const { promisify } = require('util');
// 📦588 # fix(defensive): wrap require('xlsx') para que la app no crashee si xlsx no esta disponible
let xlsx = null;
try {
  xlsx = require('xlsx');
} catch (e) {
  console.warn('[MAIN] ⚠️ xlsx module not available, Excel features disabled:', e.message);
}
const os = require('os');
// 📦648-fix2 — Try/catch al require de electron-updater.
// RACE CONDITION: durante el auto-update, el instalador NSIS reemplaza
// los archivos de la app. Si la nueva versión arranca antes de que
// `node_modules\electron-updater` termine de copiarse, el require falla
// y la app crashea con "Cannot find module 'electron-updater'". Ahora
// capturamos el error y usamos un STUB no-op para que el resto del código
// (config + listeners + checkForUpdates + downloadUpdate + quitAndInstall)
// no crashee. La próxima vez que el user reinicie la app, el módulo ya
// estará presente y el auto-update funcionará normal.
let autoUpdater = null;
try {
  ({ autoUpdater } = require('electron-updater'));
} catch (e) {
  console.warn('[MAIN] ⚠️ electron-updater no disponible (probable update en curso):', e.message);
  // Stub fallback: misma shape que el original, todas las funciones no-op.
  // Cualquier setter de propiedad funciona (es un objeto JS normal).
  autoUpdater = {
    autoDownload: false,
    autoInstallOnAppQuit: false,
    autoRunAppAfterInstall: false,
    disableDifferentialDownload: false,
    requestHeaders: {},
    timeout: 30000,
    forceDevUpdateConfig: false,
    on: function () { /* no-op */ },
    checkForUpdates: function () { return Promise.resolve(null); },
    downloadUpdate: function () { /* no-op */ },
    quitAndInstall: function () { /* no-op */ }
  };
}
const log = require('electron-log');
const ExcelJS = require('exceljs');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

// Importar handlers de investigación de accidentes
const investigacionHandlers = require('./modules/gestion-salud/investigacion-accidentes/investigacion_handlers.js');
const _findInvestigacionSubmodulePath = investigacionHandlers._findInvestigacionSubmodulePath;
const _discoverInvestigations = investigacionHandlers._discoverInvestigations;
const _isSamePerson = investigacionHandlers._isSamePerson;
const _analyzeInvestigationState = investigacionHandlers._analyzeInvestigationState;
const _extractYearFromPath = investigacionHandlers._extractYearFromPath;
const _findReportesAccidentesSubmodulePath = investigacionHandlers._findReportesAccidentesSubmodulePath;

// Importar handlers de Archivo y Retención Documental (Submódulo 2.5.1)
const { registerArchivoRetencionHandlers } = require('./modules/gestion-integral/archivo-retencion/archivo-retencion-main');

// Importar módulo de Frecuencia de la Accidentalidad (Submódulo 3.3.1)
const excelBridge = require('./main/excel-bridge');

// Importar handlers de Inspecciones Sistemáticas (Submódulo 4.2.4)
const { registerInspeccionesHandlers } = require('./main/inspecciones-bridge');

// Importar handlers de Mantenimiento Periódico (Submódulo 4.2.5)
const { registerMantenimientoHandlers } = require('./main/mantenimiento-bridge');

// Importar handlers de Identificación de Peligros (Submódulo 4.1.2)
const { registerIdentificacionPeligrosHandlers } = require('./main/identificacion-peligros-bridge');

// Importar handlers de Revisión por la Alta Dirección (Submódulo 6.1.3)
const { registerRevisionAltaDireccionHandlers } = require('./main/revision-alta-direccion-bridge');
// 📦800 (2026-09-21) — Importar handlers de Definición de Indicadores (Submódulo 6.1.1)
const { registerVerificacionIndicadoresHandlers } = require('./main/indicadores-verificacion-bridge');
// Importar handlers de Auditoría Anual (Submódulo 6.1.2) — F1 (2026-06-19)
const { registerAuditoriaAnualHandlers } = require('./main/auditoria-anual-bridge');
const { registerAccionesPreventivasCorrectivasHandlers } = require('./main/acciones-preventivas-correctivas-bridge');
// 📦465 (2026-07-03) — Handlers de Seguimiento de Gestación (Salud Materna)
const { registerGestacionHandlers, SCHEMA_SQL: GESTACION_SCHEMA_SQL, MIGRATIONS_SQL: GESTACION_MIGRATIONS_SQL } = require('./main/gestacion-bridge');
// 📦701 (2026-08-11) — Handlers de Seguimiento de Incapacidad (respaldo en SQLite)
const { registerSeguimientoIncapacidadHandlers, SCHEMA_SQL: SEG_INC_SCHEMA_SQL, MIGRATIONS_SQL: SEG_INC_MIGRATIONS_SQL } = require('./main/seguimiento-incapacidad-bridge');
// 📦1095 (2026-11-23) — Bridge de ausentismo (3.3.6). SQLite es la fuente de
// verdad de las incapacidades; el Excel oficial (PI/PG/GI-FO-076) se genera
// con el boton "Exportar a Excel", que escribe una COPIA.
const { registerAusentismoHandlers, SCHEMA_SQL: AUSENTISMO_SCHEMA_SQL } = require('./main/ausentismo-bridge');
const { registerEventosCumplidosHandlers, SCHEMA_SQL: EVENTOS_CUMPLIDOS_SCHEMA_SQL } = require('./main/eventos-cumplidos-bridge');
// K+AIR Calendar — bridge de eventos rápidos (botón calendario del header)
const { registerEventosRapidosHandlers } = require('./main/eventos-rapidos-bridge');
// 📦1183 · El PDF del Informe Gerencial del Plan de Trabajo (módulo puro: no usa Electron).
const { construirInformePdf } = require('./main/plan-informe-pdf');
// Notificaciones persistentes (correo + eventos) — bridge IPC + servicio de detección
const { registerNotificationsHandlers } = require('./main/notifications-bridge');
const notificationsService = require('./main/notifications-service');
const { createEmailDetector } = require('./main/notifications-email');
// Task 5 — gate real de bandeja (admin o users.bandeja_integrada_enabled=1)
const { createBandejaGate } = require('./main/notifications-gate');
// 📦531 — Persistencia de planes de acción del submódulo 2.3.1 Evaluación Inicial
const { registerEvaluacionActionPlansHandlers, SCHEMA_SQL: EVAL_ACTION_PLANS_SCHEMA_SQL } = require('./main/evaluacion-action-plans-bridge');
// 📦589 — Submódulo 3.1.3 Perfiles de cargo y Profesiograma (Salud)
const { registerProfesiogramaHandlers, SCHEMA_SQL: PROFESIOGRAMA_SCHEMA_SQL } = require('./main/profesiograma-bridge');
// 📦762 — Certificados de aptitud del submódulo 3.1.4 Evaluaciones Médicas
// Ocupacionales. Antes no se guardaba nada (era solo un explorador de carpetas).
const { registerEvaluacionesMedicasHandlers, SCHEMA_SQL: EMO_CERT_SCHEMA_SQL, MIGRATIONS_SQL: EMO_CERT_MIGRATIONS_SQL } = require('./main/evaluaciones-medicas-bridge');
// 📦985 (2026-10-28) — Resolver los archivos de una carpeta de la estructura.
// El mapeo (📦866) quitó `files[]` del config, pero los handlers de ausentismo
// lo seguían leyendo: toda empresa re-mapeada quedaba sin registros de
// ausentismo aunque el Excel estuviera en la carpeta.
const { resolverArchivosNodo } = require('./main/structure-files');
// 📦986 (2026-10-28) — Comprobar que el Python encontrado tenga pandas y
// openpyxl. Sin esto, un Python cualquiera del PATH (que responde --version pero
// no tiene pandas) pasaba el chequeo y el fallo aparecia a mitad de uso.
const { pythonTieneDependencias, PYTHON_DEPS_REQUERIDAS } = require('./main/python-deps');
// 📦702 (2026-08-13) — Permisos de Bandeja Integrada por usuario
// Hasta ahora el iframe de Bandeja Integrada estaba disponible para todos los
// usuarios. Con este bridge, el admin puede condicionar el acceso por usuario
// desde Configuración > Ajustes de Usuario > Gestión de Usuario (toggle por user).
// El admin global SIEMPRE tiene acceso (forzado en el handler).
const { registerBandejaIntegradaPermissionsHandlers, MIGRATIONS_SQL: BANDEJA_PERMS_MIGRATIONS_SQL } = require('./main/bandeja-integrada-permissions-bridge');
// 📦705 (2026-08-13) — Roles y Responsabilidades (estándar 1.1.2 Res. 0312 + Dto. 1072)
const { registerRolesResponsabilidadesHandlers } = require('./main/roles-responsabilidades-bridge');
// 📦 Bandeja Integrada — Schema SQLite para emails (threads, messages, labels, attachments)
// Inspirado en Mail-0/Zero (https://github.com/Mail-0/Zero) — mismo patrón que
// GESTACION_SCHEMA_SQL: CREATE TABLE IF NOT EXISTS + migraciones idempotentes.
const { EMAIL_SCHEMA_SQL, EMAIL_MIGRATIONS_SQL } = require('./main/email-schema-sql');
// 📦658 — FURAT (Reportes de Accidentes) — Schema + handler
const { FURAT_SCHEMA_SQL, FURAT_MIGRATIONS_SQL } = require('./main/furat-schema-sql');
const { registerFuratHandlers } = require('./main/furat-bridge');
// 📦1229 — ARL Colmena: conectar con la ARL (login, sesión y Excel de accidentes).
// El configPath es el mismo que usa auth-credentials.js: de ahí se deriva el .enc de la ARL.
const { registerArlHandlers, exportarReporte: arlExportarReporte, prepararDescarga: arlPrepararDescarga, cerrarPortal: arlCerrarPortal, consultarAccidentesSinRadicar: arlConsultarAccidentesSinRadicar } = require('./main/arl-colmena-bridge');
// 📦1246 — La descarga AUTOMATICA del Excel de la ARL (lunes y viernes). El
// reloj vive en el proceso principal y usa la MISMA descarga y la MISMA
// carpeta que el boton del 3.2.3: no hay un segundo camino de export.
const { registrarProgramadorArl } = require('./main/arl-programador');
// 📦1254 — La ultima descarga/automatizacion del 3.2.3 por empresa: se
// guarda en un archivo chico y sobrevive al reinicio de la app.
const { registrarUltimaDescargaArl } = require('./main/arl-ultima-descarga');
// 📦1253 — El reloj de la CONSULTA automatica de los accidentes sin radicar
// (3.2.1). Es el MISMO reloj del 3.2.3: solo cambian el archivo donde vive
// la configuracion y la consulta que hace (la de los accidentes sin radicar).
const { registrarProgramadorFurat } = require('./main/furat-programador');
const { registrarUltimaConsultaFurat } = require('./main/furat-ultima-consulta');
// 📦1230 — Lector del Excel del 3.2.3 (acepta el archivo de la empresa y el
// que exporta la ARL Colmena: los encabezados se buscan por nombre).
const { leerRegistroEstadistico } = require('./utils/registroEstadisticoExcel');
// 📦708 (2026-08-15) — Presupuesto SG-SST (1.1.3 Asignación de Recursos) — Schema + bridge
// FASE 0: Bridge registrado, schema creado, handlers stub. La UI sigue usando
// Excel. El bridge NO está expuesto en preload.js — los canales existen pero
// nada los llama hasta Fase 1. Plan: docs/plans/presupuesto-bd-migration.md
const { registerPresupuestoHandlers, SCHEMA_SQL: PRESUPUESTO_SCHEMA_SQL, SCHEMA_ALTERS: PRESUPUESTO_SCHEMA_ALTERS, MIGRATIONS_SQL: PRESUPUESTO_MIGRATIONS_SQL, MIGRATION_IDS: PRESUPUESTO_MIGRATION_IDS } = require('./main/presupuesto-bridge');
// 📦825 (2026-09-29) — Programas del 3.1.2 (Medicina Preventiva: SVE / DME / Promoción)
// Schema con 2 tablas (mp_programas + mp_programa_secciones) y bridge con 7
// canales `medprev:programas:*`. Mutaciones con auth dura (validateSession).
const { registerMedprevProgramasHandlers, SCHEMA_SQL: MEDPREV_PROGRAMAS_SCHEMA_SQL, SCHEMA_ALTERS: MEDPREV_PROGRAMAS_SCHEMA_ALTERS, MIGRATIONS_SQL: MEDPREV_PROGRAMAS_MIGRATIONS_SQL, MIGRATION_IDS: MEDPREV_PROGRAMAS_MIGRATION_IDS } = require('./main/medprev-programas-bridge');
// 📦827 (2026-09-30) — DATOS del programa SVE del 3.1.2.
// Schema con 8 tablas (mp_sve_*) y bridge con 13 canales `medprev:sve:*`.
// Hasta acá el contenido del SVE (casos, plan PHVA, indicadores) vivía en
// localStorage del renderer: no entraba al .kairsync, no viajaba entre máquinas
// y se perdía al reinstalar. Mutaciones con auth dura (validateSession).
const { registerMedprevSveDatosHandlers, SCHEMA_SQL: MEDPREV_SVE_SCHEMA_SQL, SCHEMA_ALTERS: MEDPREV_SVE_SCHEMA_ALTERS, MIGRATIONS_SQL: MEDPREV_SVE_MIGRATIONS_SQL, MIGRATION_IDS: MEDPREV_SVE_MIGRATION_IDS } = require('./main/medprev-sve-datos-bridge');
const { aplicarMigracionesMedprevSve } = require('./main/medprev-sve-datos-schema-sql');
// 📦709 (2026-08-15) — Gestión Humana (nuevo módulo top-level: Base de Personal + Contratación)
// FASE 0: Schema con 3 tablas, bridge con 16 handlers stub + 1 diag. La UI aún
// no existe. Plan: docs/plans/2026-08-15-gestion-humana-design.md
const { registerGestionHumanaHandlers } = require('./main/gestion-humana-bridge');
const { SCHEMA_SQL: GH_SCHEMA_SQL, MIGRATIONS_SQL: GH_MIGRATIONS_SQL } = require('./main/gestion-humana-schema-sql');
// 📦1152 (2026-12-02) — ST-09 · Seguimiento de procesos de selección.
// 9 canales camelCase reservados a este módulo + el modelo de datos
// (sel_aspirantes + sel_eventos, que ya viven en el schema de Gestión Humana).
const { registerSeleccionSeguimientoHandlers } = require('./main/seleccion-seguimiento-bridge');
// 📦101 (2026-08-20) — Firma Electrónica K+AIR v1 (I-101).
// Cliente HTTP + safeStorage para firma-service. 13 canales `firma:*` (4 config +
// 6 sign-request + 2 consent + 1 agreement). Patrón .init(ipcMain) como GH.
// Plan: docs/kair-firma-integration/READY-TO-IMPLEMENT.md §D (I-101).
// Spec: docs/gestion-humana/firma-electronica/API.md.
const { registerFirmaHandlers } = require('./main/firma-bridge');
// 📦2.1 + 📦2.2 (2026-09-08) — Representante Legal por empresa (K+AIR Firma Dual).
// Tabla + bridge IPC con 4 handlers: get / upsert / delete / validateForFirma.
// empresaId = company_key (mismo multi-tenant que gestion-humana). Plan: docs/kair-firma-dual/.
const { registerRepLegalHandlers } = require('./main/empresa-representante-legal-bridge');
const { SCHEMA_SQL: REPLEGAL_SCHEMA_SQL, MIGRATIONS_SQL: REPLEGAL_MIGRATIONS_SQL } = require('./main/empresa-representante-legal-schema-sql');
// 📦904 (2026-10-17) — Identificacion de la empresa para firma electronica.
// Datos que la empresa declara de si misma y que se muestran al trabajador en el
// bloque "Empresa que solicita tu firma" del servicio de firma.
const { registerEmpresaDatosFirmaHandlers } = require('./main/empresa-datos-firma-bridge');
const { SCHEMA_SQL: EMPRESADATOSFIRMA_SCHEMA_SQL, MIGRATIONS_SQL: EMPRESADATOSFIRMA_MIGRATIONS_SQL } = require('./main/empresa-datos-firma-schema-sql');
// 📦537 — Sync multipc (BD local <-> .kairsync en carpeta compartida)
const { registerSyncHandlers } = require('./main/sync-bridge');
// 📦538 — Generador de pcId (ID unico por PC para el sync multipc)
const pcidGenerator = require('./main/pcid-generator');

// Capturar promesas no manejadas globalmente
process.on('unhandledRejection', (reason, promise) => {
  const errorMessage = `
Unhandled Rejection at: Promise ${promise}
Reason: ${reason instanceof Error ? reason.stack : JSON.stringify(reason)}
`;
  console.error(errorMessage);
  log.error(errorMessage); // Loguear a archivo

  // Mostrar un diálogo de error solo si la app ya está lista
  if (app.isReady()) {
    dialog.showErrorBox(
      'Error Inesperado en el Proceso Principal',
      'Ha ocurrido un error no controlado. La aplicación podría estar inestable.\n\n' +
      'Por favor, revise los logs para más detalles.\n\n' +
      `Razón: ${reason instanceof Error ? reason.message : reason}`
    );
  }
}); 

// --- Helper: Retry con exponential backoff para rate limiting (HTTP 429) ---
// Usado en handlers de Gmail API para evitar quota exceeded.
function withRetry(fn, options) {
  options = options || {};
  var maxRetries = options.maxRetries || 3;
  var baseDelay = options.baseDelay || 1000;
  var maxDelay = options.maxDelay || 30000;
  var attempt = 0;

  return new Promise(function (resolve, reject) {
    function attemptFn() {
      fn().then(resolve).catch(function (e) {
        var isRateLimit = e && e.code === 429;
        var isQuotaExceeded = e && e.message && e.message.indexOf('Quota exceeded') >= 0;
        var isRetryable = isRateLimit || isQuotaExceeded || (e && e.code >= 500);

        if (!isRetryable || attempt >= maxRetries) {
          reject(e);
          return;
        }

        attempt++;
        var delay = Math.min(baseDelay * Math.pow(2, attempt - 1) + Math.random() * 1000, maxDelay);
        console.warn('[MAIN] Rate limit/quota hit (attempt ' + attempt + '/' + maxRetries + '), reintentando en ' + Math.round(delay) + 'ms:', e.message);
        setTimeout(attemptFn, delay);
      });
    }
    attemptFn();
  });
}

// --- Configuración del Auto-Updater ---
log.transports.file.level = 'info';
autoUpdater.logger = log;
// 📦546 — Flujo "tipo Chrome": descarga en background + instala al cerrar.
// A) autoDownload=true: apenas detecta update-available, baja el .exe sin pedir click.
// B) El toast del renderer (window.updateNotifier.notifyAvailable) muestra el progreso.
// C) autoInstallOnAppQuit=true: cuando el usuario cierra la app, si hay update descargado,
//    se instala solo. Al reabrir, ya está en la nueva versión.
// Nota: el botón "Descargar" del panel sigue existiendo como fallback por si falla la auto-descarga.
autoUpdater.autoDownload = true;          // Descarga automática apenas detecta update-available
autoUpdater.autoInstallOnAppQuit = true;  // Instala automáticamente al cerrar la app
autoUpdater.autoRunAppAfterInstall = true;
// 📦583 (Loop 11) — Workaround ORIGINAL: deshabilitar differential download.
//   Bug en builder-util-runtime: SHA512 en formatos inconsistentes (hex vs
//   base64) durante el DifferentialDownloader → "sha512 checksum mismatch"
//   falsos. Workaround: forzar full download (264 MB) siempre.
//
// 🔄 RE-AUDIT-2026-09-10 (v0.1.196) — Differential downloads RE-HABILITADOS
//   condicionalmente via env var. Razones:
//   - Hoy descargar 391 MB por update es inaceptable para clientes con
//     internet lento (zonas rurales Colombia, planes de datos limitados).
//   - La versión actual de electron-updater (6.6.2) puede tener el bug
//     YA ARREGLADO. No lo podemos saber sin probar.
//   - Si el bug persiste, electron-updater hace fallback automático a full
//     download cuando el diff falla (graceful degradation), así que el
//     peor caso es: download más lento, no instalación rota.
//   - Override con KAIR_USE_FULL_UPDATE=1 para volver al modo conservador
//     (full download siempre). Sin env var = deltas activos (default).
const useFullUpdate = process.env.KAIR_USE_FULL_UPDATE === '1';
autoUpdater.disableDifferentialDownload = useFullUpdate;
if (useFullUpdate) {
  console.log('[UPDATER] KAIR_USE_FULL_UPDATE=1 → differential download DESHABILITADO (full download 391 MB)');
} else {
  console.log('[UPDATER] Differential download HABILITADO (patches ~20-50 MB). Override con KAIR_USE_FULL_UPDATE=1');
}
// Configurar timeout para evitar cuelgues en conexiones lentas
// (P2-1 audit-2026-09-10: quitado Cache-Control: no-cache — GitHub ya devuelve
// ETag y electron-updater lo respeta. El "no-cache" forzaba re-validación en
// cada check, aumentando latencia y reduciendo el rate-limit efectivo.)
autoUpdater.timeout = 30000; // 30 segundos máximo de espera para respuesta de GitHub API

// En modo desarrollo, forzar uso de dev-app-update.yml para que el updater funcione
if (!app.isPackaged) {
  autoUpdater.forceDevUpdateConfig = true;
  console.log('[UPDATER] Modo desarrollo: forceDevUpdateConfig activado');
}
// ------------------------------------

const execPromise = promisify(exec);

// 📦867 (Fase 4) — el mapeo necesita leer `stderr` EN VIVO para mandar progreso a la UI
// mientras Python escanea; con promisify recién se veía cuando el proceso terminaba.
// `promisify(execFile)` resuelve con {stdout, stderr} y NO expone el proceso hijo, así
// que no hay dónde engancharse. Este wrapper devuelve la misma promesa —mismos argumentos,
// mismos errores, mismo resultado— con `.child` colgado. Los demás call sites de
// execFilePromise no leen `.child`, así que su comportamiento no cambia.
const execFilePromise = (cmd, args, options) => {
    let hijo = null;
    const promesa = new Promise((resolve, reject) => {
        hijo = execFile(cmd, args, options, (err, stdout, stderr) => {
            if (err) reject(err); else resolve({ stdout, stderr });
        });
    });
    promesa.child = hijo;
    return promesa;
};

// --- Detección robusta de Python ---
// EXPONER A GLOBAL PARA QUE LOS HANDLERS PUEDAN USARLO
global.cachedPythonPath = null;

/**
 * Obtiene la ruta de Python empaquetado con la aplicación.
 * En producción, usa Python embeddable incluido en resources/python-embed/
 * En desarrollo, usa Python del sistema o .venv
 * 
 * @returns {Promise<string>} - Ruta al ejecutable de Python
 */
async function getEmbeddedPythonPath() {
    const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;
    
    if (isDev) {
        // Desarrollo: usar Python del sistema o .venv
        console.log('[PYTHON] Modo desarrollo: buscando Python del sistema...');
        return await findPython();
    } else {
        // Producción: usar Python empaquetado
        const embeddedPythonPath = path.join(process.resourcesPath, 'python-embed', 'python.exe');
        console.log(`[PYTHON] Modo producción: verificando Python empaquetado en: ${embeddedPythonPath}`);
        
        if (fs.existsSync(embeddedPythonPath)) {
            console.log('[PYTHON] ✓ Python empaquetado encontrado');
            return embeddedPythonPath;
        } else {
            console.warn('[PYTHON] ⚠ Python empaquetado NO encontrado, usando fallback al sistema');
            // Fallback: buscar Python en sistema
            return await findPython();
        }
    }
}

async function findPython() {
	console.log('[DEBUG] Starting Python path search');

	// 1. Priorizar Python del proyecto (python-embed y .venv) antes que el del sistema
	// Esto garantiza que se use el Python con todas las dependencias instaladas.
	// 📦700: cuando la app está empaquetada con asar: true, Python se copia
	// a process.resourcesPath/python-embed/ vía extraResources (FUERA del asar,
	// porque .exe no se puede ejecutar desde dentro de un .asar). En desarrollo
	// está en __dirname/Portear/python-embed/.
	const isPackaged = app && typeof app.isPackaged === 'boolean' ? app.isPackaged : false;
	const baseDir = isPackaged ? (process.resourcesPath || __dirname) : __dirname;
	const projectPythonPaths = [
		path.join(baseDir, 'python-embed', 'python.exe'),
		path.join(baseDir, 'Portear', 'python-embed', 'python.exe'),
		path.join(baseDir, 'Portear', '.venv', 'Scripts', 'python.exe')
	];

	// 📦986 — Candidatos que EJECUTAN pero a los que les faltan pandas/openpyxl.
	// Se guardan para poder decir en el error final cuales eran y que les faltaba.
	const executableSinDeps = [];

	for (const p of projectPythonPaths) {
		console.log(`[DEBUG] Checking project Python: ${p}`);
		if (fs.existsSync(p)) {
			try {
				await execFilePromise(p, ['--version']);
				// 📦986 — Que responda no basta: tiene que tener pandas y openpyxl.
				if (!(await pythonTieneDependencias(p))) {
					console.warn(`[WARN] Project Python found but missing ${PYTHON_DEPS_REQUERIDAS.join('/')}: ${p}`);
					executableSinDeps.push(p);
					continue;
				}
				console.log(`[SUCCESS] Project Python found at: ${p}`);
				return p;
			} catch (e) {
				console.warn(`[WARN] Project Python found but not executable: ${p}. Error: ${e.message}`);
				continue;
			}
		} else {
			console.log(`[DEBUG] Project Python not found at: ${p}`);
		}
	}

	// 2. Buscar en la variable de entorno PATH
	console.log('[DEBUG] Searching for "python.exe" in system PATH');
	try {
		const { stdout } = await execPromise('where python');
		const potentialPaths = stdout.split(/\r?\n/).filter(p => p.endsWith('python.exe'));

		for (const p of potentialPaths) {
			const trimmedPath = p.trim();
			if (trimmedPath && fs.existsSync(trimmedPath)) {
				try {
					console.log(`[DEBUG] Testing Python executable from PATH: ${trimmedPath}`);
					await execFilePromise(trimmedPath, ['--version']);
					// 📦986 — Mismo chequeo que en los Python del proyecto.
					if (!(await pythonTieneDependencias(trimmedPath))) {
						console.warn(`[WARN] Python from PATH missing ${PYTHON_DEPS_REQUERIDAS.join('/')}: ${trimmedPath}`);
						executableSinDeps.push(trimmedPath);
						continue;
					}
					console.log(`[SUCCESS] Python found in PATH at: ${trimmedPath}`);
					return trimmedPath;
				} catch (e) {
					console.warn(`[WARN] Path from PATH found but not executable: ${trimmedPath}. Error: ${e.message}`);
					continue;
				}
			}
		}
	} catch (e) {
		console.log('[DEBUG] "where python" command failed or returned no results. Will check common paths.');
	}

	// 3. Si no se encuentra en PATH, buscar en rutas comunes (fallback)
	console.log('[DEBUG] Python not found in PATH, checking common installation directories.');
	const username = os.userInfo().username;
	console.log('[DEBUG] Current username:', username);
	const commonPaths = [
		`C:\\Users\\${username}\\AppData\\Local\\Programs\\Python\\Python314\\python.exe`,
		`C:\\Users\\${username}\\AppData\\Local\\Programs\\Python\\Python313\\python.exe`,
		`C:\\Users\\${username}\\AppData\\Local\\Programs\\Python\\Python312\\python.exe`,
		`C:\\Users\\${username}\\AppData\\Local\\Programs\\Python\\Python311\\python.exe`,
		`C:\\Users\\${username}\\AppData\\Local\\Programs\\Python\\Python310\\python.exe`,
		'C:\\Python314\\python.exe',
		'C:\\Python313\\python.exe',
		'C:\\Python312\\python.exe',
		'C:\\Python311\\python.exe',
		'C:\\Python310\\python.exe',
		'C:\\Program Files\\Python314\\python.exe',
		'C:\\Program Files\\Python313\\python.exe',
		'C:\\Program Files\\Python312\\python.exe',
		'C:\\Program Files\\Python311\\python.exe',
		'C:\\Program Files\\Python310\\python.exe',
		`C:\\Users\\${username}\\AppData\\Local\\Microsoft\\WindowsApps\\python.exe`,
		`C:\\Users\\${username}\\AppData\\Local\\Microsoft\\WindowsApps\\python3.exe`
	];

	for (const p of commonPaths) {
		console.log(`[DEBUG] Checking common path: ${p}`);
		if (fs.existsSync(p)) {
			try {
				console.log(`[DEBUG] Testing Python executable: ${p}`);
				await execFilePromise(p, ['--version']);
				// 📦986 — Mismo chequeo que en los otros candidatos.
				if (!(await pythonTieneDependencias(p))) {
					console.warn(`[WARN] Common Python missing ${PYTHON_DEPS_REQUERIDAS.join('/')}: ${p}`);
					executableSinDeps.push(p);
					continue;
				}
				console.log(`[SUCCESS] Python found at: ${p}`);
				return p;
			} catch (e) {
				console.warn(`[WARN] Path found but not executable: ${p}. Error: ${e.message}`);
				continue;
			}
		} else {
			console.log(`[DEBUG] Path does not exist: ${p}`);
		}
	}

	// 📦986 — Si hubo ejecutables pero sin las dependencias, el mensaje tiene que
	// decirlo: "instale Python" no ayuda si el problema es que le faltan las
	// librerias. Sin esto el fallo aparece a mitad de uso como
	// "ModuleNotFoundError: No module named 'pandas'".
	if (executableSinDeps.length > 0) {
		throw new Error(
			'Se encontro un Python ejecutable, pero le faltan ' + PYTHON_DEPS_REQUERIDAS.join(' y ') +
			': ' + executableSinDeps.join(' | ') + '. ' +
			'K+AIR necesita esas librerias para registrar incapacidades, generar actas y calcular indicadores. ' +
			'Si tiene el repositorio: ejecute scripts\\prepare-python-embed.bat. ' +
			'Si usa la app instalada: reinstale K+AIR desde un instalador que incluya el Python embebido ' +
			'(se copia desde Portear\\python-embed, que esta en .gitignore y por eso no viaja en el repo).'
		);
	}

	throw new Error('No se pudo encontrar un ejecutable de Python válido en el PATH del sistema ni en las rutas conocidas.');
}

async function getPython() {
    console.log('[DEBUG] Current global.cachedPythonPath:', global.cachedPythonPath);

    // Si hay un cache, verificar que exista y sea ejecutable
    if (global.cachedPythonPath) {
        if (fs.existsSync(global.cachedPythonPath)) {
            try {
                await execFilePromise(global.cachedPythonPath, ['--version']);
                console.log('[DEBUG] Using cached Python path:', global.cachedPythonPath);
                return global.cachedPythonPath;
            } catch (e) {
                console.log('[DEBUG] Cached Python path is not executable, clearing cache:', global.cachedPythonPath);
                global.cachedPythonPath = null;
            }
        } else {
            console.log('[DEBUG] Cached Python path does not exist, clearing cache:', global.cachedPythonPath);
            global.cachedPythonPath = null;
        }
    }

    // Usar Python empaquetado (producción) o buscar Python desde cero (desarrollo)
	global.cachedPythonPath = await getEmbeddedPythonPath();
	console.log('[DEBUG] New Python path cached:', global.cachedPythonPath);
	return global.cachedPythonPath;
}

global.getPython = getPython;

/**
 * Obtiene la ruta correcta para scripts de Python tanto en desarrollo como en app empaquetada.
 * En producción, los scripts se empaquetan en process.resourcesPath/python-scripts/
 * En desarrollo, están en __dirname/Portear/src/
 * 
 * @param {string} scriptName - Nombre del script Python (ej: 'map_directory.py')
 * @returns {string} - Ruta absoluta al script
 */
function getPythonScriptPath(scriptName) {
    const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;
    const resourcesPath = isDev 
        ? __dirname 
        : (process.resourcesPath || __dirname);
    
    const scriptDir = isDev ? 'Portear/src' : 'python-scripts';
    return path.join(resourcesPath, scriptDir, scriptName);
}

let mainWindow;
let loadingWindow = null;
let isWindowCreated = false; // Variable para rastrear si la ventana ya ha sido creada

// --- Función de Logging Centralizada ---
function sendLog(message, level = 'INFO') {
  console.log(`[${level}] ${message}`); // Log to main process console
  // 📦547 — También escribir al archivo de log (vía electron-log) para que
  // sea visible en C:\Users\<user>\AppData\Roaming\sgsst-electron-app\logs\main.log
  // Sin esto, los mensajes de mi código (auto-updater, handlers, sync) NO
  // aparecían en el archivo y solo se veían en consola de Electron.
  if (log && typeof log[level.toLowerCase()] === 'function') {
    log[level.toLowerCase()](`[${level}] ${message}`);
  } else if (log && typeof log.info === 'function') {
    log.info(`[${level}] ${message}`);
  }
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('log-message', message, level);
  }
}

// Ruta del archivo de configuración
const configPath = path.join(app.getPath('userData'), 'config.json');

// 📦103.A1.1 · Helper para persistir/recuperar config.companyPaths[companyKey].nit
// Usa el patrón atómico (tmp + rename + backup) heredado de sync-config-writer.
// Reutilizado por los handlers IPC company-nit:get / company-nit:set abajo.
const companyConfigWriter = require('./main/company-config-writer');

// ===============================
// 🗄️ BASE DE DATOS LOCAL (SQLite)
// ===============================
let db = null;
let dbInitialized = false;

function readConfigSync() {
  try {
    if (!fsSync.existsSync(configPath)) return {};
    const data = fsSync.readFileSync(configPath, 'utf8');
    return JSON.parse(data || '{}');
  } catch (e) {
    console.warn('[DB] Error leyendo config.json:', e.message);
    return {};
  }
}

// 📦873 — Registro de aceptación de Términos y Condiciones / tratamiento de datos.
// Una fila por aceptación (histórico completo, nunca se pisa): es la prueba del
// consentimiento previo, expreso e informado (Ley 1581 de 2012, art. 5 y 8).
const CONSENT_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS consent_acceptance (
  device_id            TEXT    NOT NULL,
  app_version          TEXT    NOT NULL,
  document_version     TEXT    NOT NULL,
  usuario              TEXT,
  email                TEXT,
  nombres              TEXT,
  acepta_terminos      INTEGER NOT NULL,
  acepta_datos         INTEGER NOT NULL,
  acepta_datos_sensibles INTEGER NOT NULL,
  version_terminos     TEXT,
  version_privacidad   TEXT,
  texto_hash           TEXT,
  ip_local             TEXT,
  user_agent           TEXT,
  aceptado_en          TEXT    NOT NULL,
  created_at           TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_consent_device   ON consent_acceptance(device_id);
CREATE INDEX IF NOT EXISTS idx_consent_aceptado ON consent_acceptance(aceptado_en);
`;

function initDbOnce() {
  if (dbInitialized) return;
  const dbPath = path.join(app.getPath('userData'), 'kair.db');

  try {
    db = new Database(dbPath);
    // 📦 Bandeja Integrada — Compartir la instancia con módulos en main/
    // (email-db.js la usa para CRUD de threads/messages/labels).
    require('./main/db-instance').setDb(db);
    db.pragma('journal_mode = WAL');
    // 📦824 (2026-09-29) — foreign_keys ACTIVO.
    //
    // SQLite las deja APAGADAS por defecto y por conexión. Nunca se activaron,
    // así que todos los "ON DELETE CASCADE" declarados en los schemas (presupuesto,
    // gestión humana, etc.) eran decorativos: borrar un presupuesto dejaba
    // partidas y valores mensuales huérfanos en la BD.
    //
    // El orden importa: va inmediatamente después de abrir la conexión y ANTES
    // de ejecutar cualquier schema, porque un PRAGMA no altera conexiones ya
    // abiertas ni transactions empezadas.
    //
    // ⚠️ Efecto secundario a vigilar: con foreign_keys=ON, borrar un padre con
    // hijos huérfanos (de {}) falla o cascada donde antes no pasaba nada. Si
    // aparece algún "FOREIGN KEY constraint failed" nuevo, es por acá.
    db.pragma('foreign_keys = ON');

    // 📦873 — Tabla de consentimientos (Términos y Condiciones + autorización de datos).
    // Idempotente: CREATE TABLE IF NOT EXISTS, así las bases existentes la crean solas.
    try {
      db.exec(CONSENT_SCHEMA_SQL);
    } catch (consentErr) {
      console.error('[consent] Error creando tabla consent_acceptance:', consentErr.message);
    }

    db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT UNIQUE NOT NULL,
        full_name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active',
        created_at TEXT NOT NULL,
        last_login_at TEXT
      );
      CREATE TABLE IF NOT EXISTS roles (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT UNIQUE NOT NULL
      );
      CREATE TABLE IF NOT EXISTS companies (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        company_key TEXT UNIQUE NOT NULL,
        display_name TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS user_company_roles (
        user_id INTEGER NOT NULL,
        company_id INTEGER NOT NULL,
        role_id INTEGER NOT NULL,
        PRIMARY KEY (user_id, company_id, role_id)
      );
      CREATE TABLE IF NOT EXISTS usuario_modulos (
        user_id INTEGER NOT NULL,
        modulo TEXT NOT NULL,
        permitido INTEGER NOT NULL DEFAULT 1,
        PRIMARY KEY (user_id, modulo)
      );
      CREATE TABLE IF NOT EXISTS sessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        token TEXT UNIQUE NOT NULL,
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL
      );
    `);

    // 📦1149 · Historial de ingresos por empresa. Es lo que decide cuál
    // empresa sale DESTACADA en la pantalla de empresas (opción D): una fila
    // por usuario y empresa con la última vez que entró. No es el estado de
    // la empresa: es el historial de esta persona en esta instalación.
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS company_sessions (
          user_email TEXT NOT NULL,
          company_key TEXT NOT NULL,
          last_used_at TEXT NOT NULL,
          PRIMARY KEY (user_email, company_key)
        );
      `);
      console.log('[DB] 📦1149 · Tabla de company_sessions creada/verificada');
    } catch (csErr) {
      console.error('[DB] 📦1149 · Error creando tabla de company_sessions:', csErr.message);
    }

    // 📦466 (2026-07-03) — Schema de Seguimiento de Gestación (Salud Materna)
    // 2 tablas: gestaciones + seguimiento_gestacion_mensual
    // Persistencia: SQLite central en app.getPath('userData')/kair.db
    // FIX: estaba ADENTRO del template literal anterior — SQLite lo recibía como
    // texto literal y nunca creaba las tablas. Todos los IPC devolvían NO_DB.
    try {
      db.exec(GESTACION_SCHEMA_SQL);
      console.log('[DB] 📦466 · Tablas de gestacion creadas/verificadas');
    } catch (gsErr) {
      console.error('[DB] 📦466 · Error creando schema de gestacion:', gsErr.message);
    }

    // 📦468 (2026-07-04) — MIGRACIONES idempotentes sobre `gestaciones`.
    // Cada ALTER TABLE se ejecuta individualmente con try/catch: si la columna
    // ya existe, SQLite lanza "duplicate column" que se ignora silenciosamente.
    // Permite evolucionar el schema sin sistema de versiones formal.
    if (Array.isArray(GESTACION_MIGRATIONS_SQL)) {
      var applied = 0;
      var skipped = 0;
      for (var mi = 0; mi < GESTACION_MIGRATIONS_SQL.length; mi++) {
        var stmt = GESTACION_MIGRATIONS_SQL[mi];
        try {
          db.exec(stmt);
          applied++;
        } catch (migErr) {
          // "duplicate column name" = la columna ya existe, es esperado en re-ejecuciones
          if (/duplicate column/i.test(migErr.message)) {
            skipped++;
          } else {
            console.warn('[DB] 📦468 · Migración gestacion fallida:', stmt, '-', migErr.message);
          }
        }
      }
      console.log('[DB] 📦468 · Migraciones gestacion aplicadas=' + applied + ' omitidas=' + skipped);
    }

    // 📦702 (2026-08-13) — Migraciones de permisos de Bandeja Integrada.
    // ALTER TABLE idempotente sobre `users` (la tabla ya existe desde el
    // schema base en líneas 395-404). Si la columna ya existe, SQLite
    // lanza "duplicate column name" y se ignora silenciosamente.
    if (Array.isArray(BANDEJA_PERMS_MIGRATIONS_SQL)) {
      var bp_applied = 0;
      var bp_skipped = 0;
      for (var bp_i = 0; bp_i < BANDEJA_PERMS_MIGRATIONS_SQL.length; bp_i++) {
        var bp_stmt = BANDEJA_PERMS_MIGRATIONS_SQL[bp_i];
        try {
          db.exec(bp_stmt);
          bp_applied++;
        } catch (bpErr) {
          if (/duplicate column/i.test(bpErr.message)) {
            bp_skipped++;
          } else {
            console.warn('[DB] 📦702 · Migración bandeja_perms fallida:', bp_stmt, '-', bpErr.message);
          }
        }
      }
      console.log('[DB] 📦702 · Migraciones bandeja_perms aplicadas=' + bp_applied + ' omitidas=' + bp_skipped);
    }

    // 📦1135 (2026-11-30) — MIGRACIÓN de permisos: Gestión Humana se parte en
    // dos módulos ("Selección y Contratación" y "Gestión del Personal").
    // Quien tenía el módulo viejo recibe los DOS con el mismo valor de
    // `permitido`: nadie se queda sin acceso por el cambio de nombre.
    // Idempotente: si "Gestión Humana" ya no está, los INSERT no encuentran
    // filas y el DELETE no hace nada.
    try {
      db.exec("INSERT OR IGNORE INTO usuario_modulos (user_id, modulo, permitido) SELECT user_id, 'Selección y Contratación', permitido FROM usuario_modulos WHERE modulo = 'Gestión Humana'");
      db.exec("INSERT OR IGNORE INTO usuario_modulos (user_id, modulo, permitido) SELECT user_id, 'Gestión del Personal', permitido FROM usuario_modulos WHERE modulo = 'Gestión Humana'");
      db.exec("DELETE FROM usuario_modulos WHERE modulo = 'Gestión Humana'");
      console.log('[DB] 📦1135 · Permisos migrados a los 2 módulos de Gestión Humana');
    } catch (ghModErr) {
      console.warn('[DB] 📦1135 · Migración de módulos de Gestión Humana fallida:', ghModErr.message);
    }

    // 📦498 — Schema de eventos_cumplidos (marcado del calendario).
    // Tabla nueva, independiente de los modulos origen. Permite marcar
    // cualquier evento del calendario (capacitacion, gestacion, reunion,
    // etc.) como cumplido. Persistencia local, sin tocar Excel ni BD
    // externas.
    try {
      db.exec(EVENTOS_CUMPLIDOS_SCHEMA_SQL);
      console.log('[DB] 📦498 · Tabla eventos_cumplidos creada/verificada');
    } catch (cumErr) {
      console.error('[DB] 📦498 · Error creando tabla eventos_cumplidos:', cumErr.message);
    }





    // 📦701 (2026-08-11) — Schema de Seguimiento de Incapacidad (respaldo en SQLite).
    // Tablas nuevas, fuente de verdad primaria. El Excel se exporta después
    // con un botón desde la UI. Patrón idéntico a gestacion.
    try {
      db.exec(SEG_INC_SCHEMA_SQL);
      console.log('[DB] 📦701 · Tablas de seguimiento_incapacidad creadas/verificadas');
    } catch (segErr) {
      console.error('[DB] 📦701 · Error creando schema de seguimiento_incapacidad:', segErr.message);
    }
    // 📦1095 (2026-11-23) — Schema de ausentismo (3.3.6). La tabla
    // `ausentismo_registros` es la fuente de verdad de las incapacidades.
    try {
      db.exec(AUSENTISMO_SCHEMA_SQL);
      console.log('[DB] 📦1095 · Tabla de ausentismo_registros creada/verificada');
    } catch (ausErr) {
      console.error('[DB] 📦1095 · Error creando schema de ausentismo:', ausErr.message);
    }
    // Migraciones (vacías por ahora, el bridge es nuevo, pero dejamos el
    // patrón para futura evolución del schema).
    if (Array.isArray(SEG_INC_MIGRATIONS_SQL) && SEG_INC_MIGRATIONS_SQL.length > 0) {
      var segIncApplied = 0;
      var segIncSkipped = 0;
      for (var smi = 0; smi < SEG_INC_MIGRATIONS_SQL.length; smi++) {
        var segStmt = SEG_INC_MIGRATIONS_SQL[smi];
        try {
          db.exec(segStmt);
          segIncApplied++;
        } catch (segMigErr) {
          if (/duplicate column/i.test(segMigErr.message)) {
            segIncSkipped++;
          } else {
            console.warn('[DB] 📦701 · Migración seguimiento_incapacidad fallida:', segStmt, '-', segMigErr.message);
          }
        }
      }
      console.log('[DB] 📦701 · Migraciones seguimiento_incapacidad aplicadas=' + segIncApplied + ' omitidas=' + segIncSkipped);
    }

    // 📦589 — Submódulo 3.1.3 Perfiles de cargo y Profesiograma
    // Crea las 10 tablas kp_* (profesiograma, cargo, tipo_examen, etc.)
    try {
      db.exec(PROFESIOGRAMA_SCHEMA_SQL);
      console.log('[DB] 📦589 · Tablas de Profesiograma (kp_*) creadas/verificadas');
    } catch (profErr) {
      console.error('[DB] 📦589 · Error creando tablas de Profesiograma:', profErr.message);
    }

    // 📦531 — Schema de planes de acción de Evaluación Inicial. Persiste
    // los planes del submódulo 2.3.1 que antes se perdían al cerrar el
    // módulo. plan_json almacena el objeto completo (incluye seguimientos
    // y responsables). Indice por (empresa_id, year) para queries rápidas.
    try {
      db.exec(EVAL_ACTION_PLANS_SCHEMA_SQL);
      console.log('[DB] 📦531 · Tabla evaluacion_action_plans creada/verificada');
    } catch (eapErr) {
      console.error('[DB] 📦531 · Error creando tabla evaluacion_action_plans:', eapErr.message);
    }

    // 📦762 — Schema de certificados de aptitud del submódulo 3.1.4
    // Evaluaciones Médicas Ocupacionales. El control de vigencia se consulta
    // por vencimiento, y el historial del trabajador por (empresa_id, cedula).
    try {
      db.exec(EMO_CERT_SCHEMA_SQL);
      console.log('[DB] 📦762 · Tabla evaluaciones_medicas_certificados creada/verificada');
    } catch (emoErr) {
      console.error('[DB] 📦762 · Error creando tabla evaluaciones_medicas_certificados:', emoErr.message);
    }

    // 📦1160 · La columna `empresa_trabajador` se agregó después de que existieran
    // bases ya creadas: `CREATE TABLE IF NOT EXISTS` no le agrega columnas a una
    // tabla que ya existe. Cada migración es idempotente (si la columna ya
    // existe, SQLite lanza "duplicate column name" y se ignora).
    EMO_CERT_MIGRATIONS_SQL.forEach(function (sql) {
      try { db.exec(sql); } catch (migErr) { /* ya aplicada */ }
    });

    // 📦 Bandeja Integrada — Schema de emails (5 tablas: connections, threads,
    // messages, labels, attachments). Persiste el inbox de Gmail localmente
    // para carga instantánea y modo offline. Inspirado en el modelo de
    // datos de Mail-0/Zero. Mismo patrón que GESTACION_SCHEMA_SQL.
    try {
      db.exec(EMAIL_SCHEMA_SQL);
      console.log('[DB] 📦 Bandeja Integrada · Tablas de email (connections/threads/messages/labels/attachments) creadas/verificadas');
    } catch (emailErr) {
      console.error('[DB] 📦 Bandeja Integrada · Error creando schema de email:', emailErr.message);
    }
    // 📦658 — Schema FURAT (Reportes de Accidentes). Mismo patrón: CREATE TABLE IF NOT EXISTS.
    try {
      db.exec(FURAT_SCHEMA_SQL);
      console.log('[DB] 📦658 · Tabla furat_metadata creada/verificada');
      if (Array.isArray(FURAT_MIGRATIONS_SQL)) {
        for (var fmi = 0; fmi < FURAT_MIGRATIONS_SQL.length; fmi++) {
          try { db.exec(FURAT_MIGRATIONS_SQL[fmi]); } catch (fmErr) { /* skip */ }
        }
      }
    } catch (furatErr) {
      console.error('[DB] 📦658 · Error creando schema FURAT:', furatErr.message);
    }
    // 📦708 (2026-08-15) — Schema Presupuesto SG-SST (1.1.3 Asignación de Recursos).
    // 3 tablas: presupuestos + presupuesto_partidas + presupuesto_valores_mensuales.
    //
    // 📦824 (2026-09-29) — Tres arreglos que solo se ven con una BD real:
    //
    // 1) ALTER TABLE de las columnas nuevas. `CREATE TABLE IF NOT EXISTS` NO
    //    altera una tabla que ya existe, así que en toda base creada por la v1
    //    estas columnas no existían. Se aplican una por una con try/catch:
    //    el fallo esperado ("duplicate column name", cuando la BD ya es nueva)
    //    es inocuo y no interrumpe el resto.
    // 2) Migraciones con control de versión. PRESUPUESTO_MIGRATIONS_SQL estuvo
    //    vacío desde la v1 con la nota "no hay schema previo que migrar", o sea
    //    la infraestructura nunca se probó. Ahora se registran en
    //    _presupuesto_migrations y solo corren una vez.
    // 3) foreign_keys. Ver initDbOnce: se activa ANTES, en la apertura de la BD.
    try {
      db.exec(PRESUPUESTO_SCHEMA_SQL);
      console.log('[DB] 📦708 · Tablas de presupuesto (presupuestos / partidas / valores_mensuales) creadas/verificadas');

      var presAltersOk = 0, presAltersNew = 0;
      if (Array.isArray(PRESUPUESTO_SCHEMA_ALTERS)) {
        for (var pa = 0; pa < PRESUPUESTO_SCHEMA_ALTERS.length; pa++) {
          try {
            db.exec(PRESUPUESTO_SCHEMA_ALTERS[pa]);
            presAltersNew++;
          } catch (paErr) {
            presAltersOk++;   // "duplicate column name" = ya existía
          }
        }
      }
      console.log('[DB] 📦824 · ' + PRESUPUESTO_SCHEMA_ALTERS.length + ' columnas de presupuesto verificadas (' + presAltersNew + ' nuevas, ' + presAltersOk + ' ya existentes)');

      if (Array.isArray(PRESUPUESTO_MIGRATIONS_SQL) && PRESUPUESTO_MIGRATIONS_SQL.length > 0) {
        db.exec('CREATE TABLE IF NOT EXISTS _presupuesto_migrations (id TEXT PRIMARY KEY, aplicada_en TEXT NOT NULL)');
        var yaAplicadas = {};
        try {
          var filasMig = db.prepare('SELECT id FROM _presupuesto_migrations').all();
          for (var fm = 0; fm < filasMig.length; fm++) yaAplicadas[filasMig[fm].id] = true;
        } catch (readMigErr) { /* tabla recién creada */ }

        var aplicadas = 0;
        for (var pmi = 0; pmi < PRESUPUESTO_MIGRATIONS_SQL.length; pmi++) {
          var migId = (PRESUPUESTO_MIGRATION_IDS && PRESUPUESTO_MIGRATION_IDS[pmi]) || ('presup-mig-' + pmi);
          if (yaAplicadas[migId]) continue;
          try {
            db.exec(PRESUPUESTO_MIGRATIONS_SQL[pmi]);
            db.prepare('INSERT OR IGNORE INTO _presupuesto_migrations (id, aplicada_en) VALUES (?, ?)').run(migId, new Date().toISOString());
            aplicadas++;
          } catch (pmErr) {
            console.error('[DB] 📦824 · migración de presupuesto "' + migId + '" falló:', pmErr.message);
          }
        }
        if (aplicadas > 0) console.log('[DB] 📦824 · ' + aplicadas + ' migraciones de presupuesto aplicadas de ' + PRESUPUESTO_MIGRATIONS_SQL.length);
      }
    } catch (presErr) {
      console.error('[DB] 📦708 · Error creando schema de presupuesto:', presErr.message);
    }

    // 📦825 (2026-09-29) — Schema Programas 3.1.2 (Medicina Preventiva).
    // 2 tablas: mp_programas + mp_programa_secciones. Mismo patrón que
    // presupuesto: ALTERS con try/catch por sentencia, migraciones con IDs.
    try {
      db.exec(MEDPREV_PROGRAMAS_SCHEMA_SQL);
      console.log('[DB] 📦825 · Tablas de programas 3.1.2 (mp_programas / mp_programa_secciones) creadas/verificadas');

      var mpAltersOk = 0, mpAltersNew = 0;
      if (Array.isArray(MEDPREV_PROGRAMAS_SCHEMA_ALTERS)) {
        for (var ma = 0; ma < MEDPREV_PROGRAMAS_SCHEMA_ALTERS.length; ma++) {
          try {
            db.exec(MEDPREV_PROGRAMAS_SCHEMA_ALTERS[ma]);
            mpAltersNew++;
          } catch (maErr) {
            mpAltersOk++;   // "duplicate column name" = ya existía
          }
        }
      }
      if (MEDPREV_PROGRAMAS_SCHEMA_ALTERS.length > 0) {
        console.log('[DB] 📦825 · ' + MEDPREV_PROGRAMAS_SCHEMA_ALTERS.length + ' columnas de programas 3.1.2 verificadas (' + mpAltersNew + ' nuevas, ' + mpAltersOk + ' ya existentes)');
      }

      if (Array.isArray(MEDPREV_PROGRAMAS_MIGRATIONS_SQL) && MEDPREV_PROGRAMAS_MIGRATIONS_SQL.length > 0) {
        db.exec('CREATE TABLE IF NOT EXISTS _medprev_programas_migrations (id TEXT PRIMARY KEY, aplicada_en TEXT NOT NULL)');
        var mpYaAplicadas = {};
        try {
          var mpFilasMig = db.prepare('SELECT id FROM _medprev_programas_migrations').all();
          for (var mfm = 0; mfm < mpFilasMig.length; mfm++) mpYaAplicadas[mpFilasMig[mfm].id] = true;
        } catch (mpReadMigErr) { /* tabla recién creada */ }

        var mpAplicadas = 0;
        for (var mmi = 0; mmi < MEDPREV_PROGRAMAS_MIGRATIONS_SQL.length; mmi++) {
          var mpMigId = (MEDPREV_PROGRAMAS_MIGRATION_IDS && MEDPREV_PROGRAMAS_MIGRATION_IDS[mmi]) || ('medprev-mig-' + mmi);
          if (mpYaAplicadas[mpMigId]) continue;
          try {
            db.exec(MEDPREV_PROGRAMAS_MIGRATIONS_SQL[mmi]);
            db.prepare('INSERT OR IGNORE INTO _medprev_programas_migrations (id, aplicada_en) VALUES (?, ?)').run(mpMigId, new Date().toISOString());
            mpAplicadas++;
          } catch (mpMigErr) {
            console.error('[DB] 📦825 · migración de programas 3.1.2 "' + mpMigId + '" falló:', mpMigErr.message);
          }
        }
        if (mpAplicadas > 0) console.log('[DB] 📦825 · ' + mpAplicadas + ' migraciones de programas 3.1.2 aplicadas de ' + MEDPREV_PROGRAMAS_MIGRATIONS_SQL.length);
      }
    } catch (mpSchemaErr) {
      console.error('[DB] 📦825 · Error creando schema de programas 3.1.2:', mpSchemaErr.message);
    }

    // 📦827 (2026-09-30) — Schema de DATOS del programa SVE (3.1.2).
    // 8 tablas mp_sve_*: casos, plan (actividades + meses), indicadores
    // (definición + valores), morbilidad, análisis y el encabezado del
    // documento. Mismo patrón que 📦825: ALTERS con try/catch por sentencia y
    // migraciones con control de versión. La migración de CONTENIDO (volcar el
    // localStorage) NO es SQL: la dispara el renderer vía `medprev:sve:migrar`.
    try {
      db.exec(MEDPREV_SVE_SCHEMA_SQL);
      console.log('[DB] 📦827 · Tablas de datos SVE (mp_sve_*) creadas/verificadas');

      var sveAltersOk = 0, sveAltersNew = 0;
      if (Array.isArray(MEDPREV_SVE_SCHEMA_ALTERS)) {
        for (var sa = 0; sa < MEDPREV_SVE_SCHEMA_ALTERS.length; sa++) {
          try {
            db.exec(MEDPREV_SVE_SCHEMA_ALTERS[sa]);
            sveAltersNew++;
          } catch (saErr) {
            sveAltersOk++;   // "duplicate column name" = ya existía
          }
        }
      }
      if (MEDPREV_SVE_SCHEMA_ALTERS.length > 0) {
        console.log('[DB] 📦827 · ' + MEDPREV_SVE_SCHEMA_ALTERS.length + ' columnas de datos SVE verificadas (' + sveAltersNew + ' nuevas, ' + sveAltersOk + ' ya existentes)');
      }

      if (Array.isArray(MEDPREV_SVE_MIGRATIONS_SQL) && MEDPREV_SVE_MIGRATIONS_SQL.length > 0) {
        /* 📦827-fix-2 — El apagado de claves foráneas va DENTRO de la función
           compartida, no suelto acá: estas migraciones reconstruyen tablas y con
           foreign_keys activo el DROP TABLE de la tabla padre borra en cascada
           los meses del plan antes de que su propia migración los copie (32
           filas quedaron en 0 en la base real). Que el test corra la MISMA
           función es lo que hace que esto sea una guarda y no una costumbre. */
        var sveMigRes = aplicarMigracionesMedprevSve(db, {
          log: function (msg) { console.error('[DB] 📦827 · ' + msg); }
        });
        if (sveMigRes.aplicadas > 0) console.log('[DB] 📦827 · ' + sveMigRes.aplicadas + ' migraciones de datos SVE aplicadas de ' + MEDPREV_SVE_MIGRATIONS_SQL.length);
      }
    } catch (sveSchemaErr) {
      console.error('[DB] 📦827 · Error creando schema de datos SVE:', sveSchemaErr.message);
    }
    // 📦709 (2026-08-15) — Schema Gestión Humana (nuevo módulo: Base de Personal + Contratación)
    // 3 tablas: contrataciones + base_personal + gh_sedes. Sin migrations en v1.
    try {
      db.exec(GH_SCHEMA_SQL);
      console.log('[DB] 📦709 · Tablas de gestion-humana (contrataciones / base_personal / gh_sedes) creadas/verificadas');
      // 📦731 · Migrations idempotentes (mismo patrón que Presupuesto). Cada ALTER se
      // aplica individualmente; "duplicate column name" se ignora (skip).
      if (Array.isArray(GH_MIGRATIONS_SQL) && GH_MIGRATIONS_SQL.length > 0) {
        for (var ghmi = 0; ghmi < GH_MIGRATIONS_SQL.length; ghmi++) {
          try { db.exec(GH_MIGRATIONS_SQL[ghmi]); }
          catch (ghmErr) { /* skip — duplicate column / index ya existe */ }
        }
        console.log('[DB] 📦731 · ' + GH_MIGRATIONS_SQL.length + ' migraciones de gestion-humana aplicadas');
      }
    } catch (ghErr) {
      console.error('[DB] 📦709 · Error creando schema de gestion-humana:', ghErr.message);
    }
    // 📦2.1 (2026-09-08) — Schema Representante Legal por empresa (K+AIR Firma Dual).
    // 1 tabla: empresa_representante_legal. Mismo patrón que gestion-humana (try/catch + migrations idempotentes).
    try {
      db.exec(REPLEGAL_SCHEMA_SQL);
      console.log('[DB] 📦2.1 · Tabla de representante legal (empresa_representante_legal) creada/verificada');
      if (Array.isArray(REPLEGAL_MIGRATIONS_SQL) && REPLEGAL_MIGRATIONS_SQL.length > 0) {
        for (var rlmi = 0; rlmi < REPLEGAL_MIGRATIONS_SQL.length; rlmi++) {
          try { db.exec(REPLEGAL_MIGRATIONS_SQL[rlmi]); }
          catch (rlmErr) { /* skip — duplicate column / index ya existe */ }
        }
        console.log('[DB] 📦2.1 · ' + REPLEGAL_MIGRATIONS_SQL.length + ' migraciones de representante legal aplicadas');
      }
    } catch (rlErr) {
      console.error('[DB] 📦2.1 · Error creando schema de representante legal:', rlErr.message);
    }
    // 📦904 (2026-10-17) — Schema de identificacion de la empresa para firma.
    // 1 tabla: empresa_datos_firma. Mismo patron (try/catch + migrations idempotentes).
    try {
      db.exec(EMPRESADATOSFIRMA_SCHEMA_SQL);
      console.log('[DB] 📦904 · Tabla de datos de firma (empresa_datos_firma) creada/verificada');
      if (Array.isArray(EMPRESADATOSFIRMA_MIGRATIONS_SQL) && EMPRESADATOSFIRMA_MIGRATIONS_SQL.length > 0) {
        for (var edfmi = 0; edfmi < EMPRESADATOSFIRMA_MIGRATIONS_SQL.length; edfmi++) {
          try { db.exec(EMPRESADATOSFIRMA_MIGRATIONS_SQL[edfmi]); }
          catch (edfmErr) { /* skip — duplicate column / index ya existe */ }
        }
        console.log('[DB] 📦904 · ' + EMPRESADATOSFIRMA_MIGRATIONS_SQL.length + ' migraciones de datos de firma aplicadas');
      }
    } catch (edfErr) {
      console.error('[DB] 📦904 · Error creando schema de datos de firma:', edfErr.message);
    }
    // Migraciones idempotentes para email (mismo patrón que gestacion)
    if (Array.isArray(EMAIL_MIGRATIONS_SQL)) {
      var emailApplied = 0;
      var emailSkipped = 0;
      for (var emi = 0; emi < EMAIL_MIGRATIONS_SQL.length; emi++) {
        var emStmt = EMAIL_MIGRATIONS_SQL[emi];
        try {
          db.exec(emStmt);
          emailApplied++;
        } catch (emMigErr) {
          if (/duplicate column/i.test(emMigErr.message)) {
            emailSkipped++;
          } else {
            console.warn('[DB] 📦 Bandeja Integrada · Migración email fallida:', emStmt, '-', emMigErr.message);
          }
        }
      }
      if (emailApplied > 0 || emailSkipped > 0) {
        console.log('[DB] 📦 Bandeja Integrada · Migraciones email aplicadas=' + emailApplied + ' omitidas=' + emailSkipped);
      }
    }

    const roleNames = ['Administrador', 'SST', 'Auditoría', 'Gerencia', 'Recursos Humanos'];
    const insertRole = db.prepare('INSERT OR IGNORE INTO roles (name) VALUES (?)');
    roleNames.forEach(r => insertRole.run(r));

    const userCount = db.prepare('SELECT COUNT(1) AS total FROM users').get().total;
    if (userCount === 0) {
      const defaultEmail = 'admin@kair.local';
      const defaultPass = 'Admin123!';
      const hash = bcrypt.hashSync(defaultPass, 10);
      db.prepare(`
        INSERT INTO users (email, full_name, password_hash, status, created_at)
        VALUES (?, ?, ?, 'active', ?)
      `).run(defaultEmail, 'Administrador K+AIR', hash, new Date().toISOString());
      console.log('[DB] Usuario admin creado por defecto:', defaultEmail);
    }

    try {
      companiesSyncInternal(db);
    } catch (syncErr) {
      console.warn('[DB] Error en companiesSyncInternal (no crítico):', syncErr.message);
    }
    dbInitialized = true;
    console.log('[DB] Base de datos inicializada en:', dbPath);
  } catch (e) {
    console.error('[DB] Error inicializando DB:', e.message);
    dbInitialized = false;
  }
}

function getDb() {
  if (!dbInitialized) {
    initDbOnce();
  }
  if (!db) throw new Error('DB_NOT_INITIALIZED');
  return db;
}

function companiesSyncInternal(localDb = null) {
  const dbRef = localDb || db;
  if (!dbRef) {
    console.warn('[DB] companiesSyncInternal llamado sin DB inicializada');
    return;
  }
  const config = readConfigSync();
  const companyPaths = config.companyPaths || {};
  const upsert = dbRef.prepare(`
    INSERT INTO companies (company_key, display_name)
    VALUES (?, ?)
    ON CONFLICT(company_key) DO UPDATE SET display_name=excluded.display_name
  `);
  Object.keys(companyPaths).forEach(key => {
    upsert.run(key, key);
  });
}

function validateSession(token) {
  if (!token) {
    return { ok: false, error: { code: 'AUTH_REQUIRED', message: 'Token requerido' } };
  }
  const localDb = getDb();
  const row = localDb.prepare('SELECT * FROM sessions WHERE token = ?').get(token);
  if (!row) {
    return { ok: false, error: { code: 'INVALID_SESSION', message: 'Sesión inválida' } };
  }
  const now = new Date();
  if (new Date(row.expires_at) <= now) {
    localDb.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return { ok: false, error: { code: 'SESSION_EXPIRED', message: 'Sesión expirada' } };
  }
  
  // Obtener información completa del usuario incluyendo sus roles y empresas
  const userInfo = localDb.prepare(`
    SELECT u.id, u.email, u.full_name, u.status,
           GROUP_CONCAT(DISTINCT c.company_key || '|' || r.name) AS user_roles
    FROM users u
    LEFT JOIN user_company_roles ucr ON ucr.user_id = u.id
    LEFT JOIN companies c ON c.id = ucr.company_id
    LEFT JOIN roles r ON r.id = ucr.role_id
    WHERE u.id = ?
    GROUP BY u.id
  `).get(row.user_id);

  // Parsear los roles del usuario
  const userRoles = [];
  const companies = [];
  if (userInfo.user_roles) {
    const rolesList = userInfo.user_roles.split(',');
    rolesList.forEach(roleEntry => {
      const [companyKey, roleName] = roleEntry.split('|');
      if (companyKey && roleName) {
        companies.push(companyKey);
        userRoles.push({ company: companyKey, role: roleName });
      }
    });
  }

  // Verificar si el usuario tiene rol de administrador en alguna empresa
  const isAdmin = userRoles.some(ur =>
    ur.role.toLowerCase() === 'administrador' ||
    ur.role.toLowerCase() === 'administrador del sistema'
  );

  // Si no tiene empresas asignadas, verificar si es el usuario administrador global por email O por rol
  const isAdminGlobal = !isAdmin && userRoles.length === 0 &&
    (userInfo.email === 'admin@kair.local' ||
     userInfo.email === 'administrador@kair.local' ||
     userInfo.email === 'admin@kair.com' ||
     userInfo.email === 'administrador@kair.com');

  // También verificar si el usuario tiene el rol "Administrador" directamente en la base de datos
  // (incluso si no tiene empresas asignadas, por si fue creado como admin global)
  const isAdminByDefault = userRoles.length === 0 && 
    userInfo.email.toLowerCase().includes('admin');

  return {
    ok: true,
    session: row,
    user: {
      id: row.user_id,
      email: userInfo.email,
      full_name: userInfo.full_name,
      companies: companies,
      roles: userRoles,
      isAdmin: isAdmin || isAdminGlobal || isAdminByDefault
    }
  };
}

/**
 * Valida que el usuario tenga rol de administrador
 * @param {object} sessionResult - Resultado de validateSession
 * @returns {object} - { ok: boolean, error?: object }
 */
function requireAdmin(sessionResult) {
  if (!sessionResult.ok) {
    return { ok: false, error: sessionResult.error };
  }
  if (!sessionResult.user.isAdmin) {
    return { 
      ok: false, 
      error: { 
        code: 'PERMISSION_DENIED', 
        message: 'Acceso denegado. Se requiere rol de administrador.' 
      } 
    };
  }
  return { ok: true };
}

// ===============================
// 🔄 SISTEMA DE AUTO-ACTUALIZACIONES
// ===============================

// Verificar actualizaciones disponibles
autoUpdater.on('checking-for-update', () => {
  sendLog('Verificando actualizaciones disponibles...', 'INFO');
  sendLog(`[UPDATER] mainWindow existe: ${mainWindow !== null}`, 'DEBUG');
  sendLog(`[UPDATER] mainWindow destruida: ${mainWindow && mainWindow.isDestroyed()}`, 'DEBUG');
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('update_checking');
    sendLog('[UPDATER] Enviado: update_checking', 'DEBUG');
  }
});

// Cuando hay una actualización disponible
// 📦503 — NO descarga automáticamente; el renderer decide cuándo bajarla
// (botón manual en el panel del header).
autoUpdater.on('update-available', (info) => {
  sendLog(`Actualización disponible: v${info.version}`, 'INFO');
  sendLog(`[UPDATER] Enviando evento update_available con versión: ${info.version}`, 'INFO');
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('update_available', info);
    sendLog('[UPDATER] Enviado: update_available (sin auto-download)', 'DEBUG');
  }
});

// Cuando NO hay actualizaciones
autoUpdater.on('update-not-available', (info) => {
  sendLog(`No hay actualizaciones disponibles. Versión actual: v${info.version}`, 'INFO');
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('update_not_available', info);
    sendLog('[UPDATER] Enviado: update_not_available', 'DEBUG');
  }
});

// Progreso de descarga
autoUpdater.on('download-progress', (progressObj) => {
  const percent = Math.round(progressObj.percent);
  const speed = (progressObj.bytesPerSecond / 1024 / 1024).toFixed(2);
  sendLog(`Descargando: ${percent}% (${speed} MB/s)`, 'INFO');
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('update_progress', { percent, speed });
  }
});

// Cuando la descarga se completa
autoUpdater.on('update-downloaded', (info) => {
  sendLog(`Actualización v${info.version} descargada. Lista para instalar.`, 'INFO');
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('update_downloaded', info);
  }

  // Re-check 60s después: cubre el caso de releases encadenadas
  // (ej: publicaste v0.1.103 mientras la app actualizaba a v0.1.102)
  // Si encuentra una más nueva, se descargará sobre la pendiente antes del reinicio
  setTimeout(() => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      sendLog('[UPDATER] Re-check post-install (60s) para detectar releases encadenadas', 'INFO');
      checkForUpdatesSafe();
    }
  }, 60 * 1000);
});

// Errores
autoUpdater.on('error', (err) => {
  sendLog(`Error en el auto-updater: ${err.message}`, 'ERROR');
  sendLog(`[UPDATER] Error details: ${JSON.stringify(err)}`, 'DEBUG');

  let errorMessage = err.message;
  let shouldRetry = false;

  // Detectar error código 2 de Squirrel (archivos en uso)
  if (err.message && err.message.includes('Exit code: 2')) {
    errorMessage = 'No se pudo instalar la actualización. Por favor, cierre otras aplicaciones e intente de nuevo.';
    sendLog('Error Squirrel código 2: archivos en uso. Intentando nuevamente...', 'WARN');
    shouldRetry = true;
  }
  
  // Detectar timeout (30 segundos sin respuesta)
  if (err.message && (
    err.message.includes('Timeout') ||
    err.message.includes('timeout') ||
    err.message.includes('ETIMEDOUT') ||
    err.message.includes('ESOCKETTIMEDOUT')
  )) {
    sendLog('[UPDATER] Timeout detectado: el servidor no respondió a tiempo.', 'WARN');
    errorMessage = 'Tiempo de espera agotado. El servidor de actualizaciones no respondió. Verifique su conexión a internet e intente de nuevo.';
    shouldRetry = false;
  }
  
  // Detectar errores de red (sin conexión, DNS, etc.)
  if (err.message && (
    err.message.includes('ERR_INTERNET_DISCONNECTED')
  )) {
    sendLog('[UPDATER] Sin conexión a internet detectada.', 'WARN');
    errorMessage = 'No tiene conexión a internet. Verifique su red e intente de nuevo.';
    shouldRetry = false;
  }

  if (err.message && (
    err.message.includes('ERR_NAME_NOT_RESOLVED')
  )) {
    sendLog('[UPDATER] Error de DNS: no se pudo resolver el nombre del servidor.', 'WARN');
    errorMessage = 'No se pudo resolver la dirección del servidor. Verifique su conexión DNS.';
    shouldRetry = false;
  }

  if (err.message && (
    err.message.includes('ERR_CONNECTION_FAILED') ||
    err.message.includes('ERR_CONNECTION_REFUSED') ||
    err.message.includes('net::ERR_')
  )) {
    sendLog('[UPDATER] Error de red detectado. No es crítico, la app funcionará normalmente.', 'WARN');
    errorMessage = 'No se pudo conectar con el servidor de actualizaciones. Verifique su conexión a internet.';
    shouldRetry = false;
  }
  
  // Detectar errores de rate limiting de GitHub API
  if (err.message && (
    err.message.includes('403') ||
    err.message.includes('rate limit')
  )) {
    sendLog('[UPDATER] Rate limit de GitHub API alcanzado. Se reintentará más tarde.', 'WARN');
    errorMessage = 'Límite de verificaciones alcanzado. Espere unos minutos e intente de nuevo.';
    shouldRetry = false;
  }

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('update_error', { message: errorMessage });
  }
  
  // Reintentar solo si es un error recuperable y después de un delay mayor
  if (shouldRetry) {
    setTimeout(() => {
      sendLog('[UPDATER] Reintentando verificación de actualizaciones...', 'INFO');
      checkForUpdatesSafe();
    }, 10000); // 10 segundos de espera
  }
});

// Función segura para verificar actualizaciones con try-catch
function checkForUpdatesSafe() {
  try {
    sendLog('[UPDATER] checkForUpdatesSafe: Iniciando verificación...', 'INFO');

    // 📦747 — No enviamos 'update_checking' manualmente: autoUpdater emite
    // 'checking-for-update' (listener ~línea 893) que ya lo envía al renderer.
    // Antes se enviaba 2 veces (manual + listener) y la UI logueaba el evento duplicado.
    const result = autoUpdater.checkForUpdates();

    // Manejar la promesa para evitar unhandled rejections
    if (result && typeof result.then === 'function') {
      result.catch((err) => {
        sendLog(`[UPDATER] checkForUpdatesSafe: Error capturado en Promise: ${err.message}`, 'ERROR');
        // El error ya será manejado por el event listener 'error'
      });
    }

    // Fallback: Si no se recibe ningún evento en 5 segundos, asumir que el check fue skipeado
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        sendLog('[UPDATER] Timeout de seguridad: verificando si el check fue completado...', 'DEBUG');
        // El evento ya habría sido enviado por los listeners si el check fue exitoso
      }
    }, 5000);
  } catch (err) {
    sendLog(`[UPDATER] checkForUpdatesSafe: Error síncrono capturado: ${err.message}`, 'ERROR');
    // El error ya será manejado por el event listener 'error'
  }
}

// Smart polling: staggered checks para cubrir gaps entre releases
// - Check inicial (al abrir la app)
// - Re-check 1 min después (cubre releases publicadas durante el último check)
// - Re-check 5 min después (cubre red lenta o rate limit en check inicial)
// - Cada 6 horas (responsivo sin castigar la GitHub API: 60 req/h sin auth)
function scheduleUpdateChecks() {
  // Check 1: Inmediato
  checkForUpdatesSafe();

  // Check 2: 1 minuto después
  setTimeout(() => {
    sendLog('[UPDATER] Smart polling: re-check a 1 minuto', 'INFO');
    checkForUpdatesSafe();
  }, 60 * 1000);

  // Check 3: 5 minutos después
  setTimeout(() => {
    sendLog('[UPDATER] Smart polling: re-check a 5 minutos', 'INFO');
    checkForUpdatesSafe();
  }, 5 * 60 * 1000);

  // Check periódico: cada 6 horas
  setInterval(() => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      sendLog('[UPDATER] Smart polling: verificación periódica cada 6h', 'INFO');
      checkForUpdatesSafe();
    }
  }, 6 * 60 * 60 * 1000);
}

// Verificar si se está ejecutando con squirrel (instalador de Windows)
if (require('electron-squirrel-startup')) {
  app.quit();
}

// Función para crear la ventana de carga (splash screen)
const createLoadingWindow = () => {
  loadingWindow = new BrowserWindow({
    width: 500,
    height: 600,
    frame: false,
    resizable: false,
    center: true,
    icon: path.join(__dirname, 'assets', 'K+AIR-multires.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'loading', 'preload-loading.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });
  loadingWindow.loadFile(path.join(__dirname, 'loading', 'loading.html'));
  loadingWindow.on('closed', () => { loadingWindow = null; });

  // Fallback: si el IPC nunca llega, mostrar mainWindow a los 10 segundos
  setTimeout(() => {
    if (loadingWindow && !loadingWindow.isDestroyed()) {
      loadingWindow.close();
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
    }
  }, 10000);
};

// Función para crear la ventana principal
const createWindow = () => {
  initDbOnce();
  // Verificar si la ventana ya ha sido creada o si mainWindow existe y no está destruida
  if (isWindowCreated && mainWindow && !mainWindow.isDestroyed()) {
    console.log('[MAIN] La ventana ya existe, trayéndola al frente...');
    mainWindow.focus();
    return;
  }
  
  console.log('[MAIN] Creando ventana principal...');
  isWindowCreated = true;
  
  mainWindow = new BrowserWindow({
    width: 1200, // Ancho inicial 1200 para mejor visualización en 1366px y 1920px
    height: 700, // Alto inicial 700 para que quepa en 768px con margen para barra de título
    minWidth: 1024, // Mínimo razonable para UI funcional
    minHeight: 650, // Permite uso en pantallas 1366x768
    show: false, // Oculta hasta que loading screen complete
    icon: path.join(__dirname, 'assets', 'K+AIR-multires.ico'),
    autoHideMenuBar: true, // 📦 Loop 47b (2026-07-21) — Oculta menú nativo por defecto.
                           // Aparece SOLO cuando se presiona Alt (comportamiento estándar
                           // de Windows para apps como Discord, Slack, VSCode, etc.).
                           // En producción además se llama a Menu.setApplicationMenu(null)
                           // para que ni siquiera aparezca con Alt (ver whenReady).
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      webviewTag: true, // Habilitar webviews para OnlyOffice
    },
  });

  // 📦873 — Los enlaces http/https del renderer se abren en el navegador del sistema, NO
  // en una ventana de Electron. Sin esto, todo `target="_blank"` abre un BrowserWindow
  // propio: el usuario ve un 404 de GitHub Pages dentro de una ventana con su propio menú,
  // y parece un fallo de la app en vez de una página que no existe.
  //
  // Solo se interceptan http/https. Los ~12 modulos de documentacion imprimen con
  // `window.open('', '_blank')`, y el handler las deja pasar: si se negaran, la impresion
  // se romperia en toda la app. Este es el unico lugar donde se decide eso.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url || '')) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  // Manejar el evento de cierre para resetear el flag
  mainWindow.on('closed', () => {
    console.log('[MAIN] Ventana principal cerrada, reseteando isWindowCreated...');
    mainWindow = null;
    isWindowCreated = false;
  });

  // Eventos de pantalla completa
  mainWindow.on('enter-full-screen', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('fullscreen-changed', true);
    }
  });
  mainWindow.on('leave-full-screen', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('fullscreen-changed', false);
    }
  });

  // Eventos de maximizar/restaurar
  mainWindow.on('maximize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('fullscreen-changed', true);
    }
  });
  mainWindow.on('unmaximize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('fullscreen-changed', false);
    }
  });

  // Consulta de estado maximizado (para inicialización de componentes)
  ipcMain.handle('get-maximized-state', () => {
    return mainWindow && !mainWindow.isDestroyed() ? mainWindow.isMaximized() : false;
  });

  // Cargar el archivo HTML principal
  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  // DevTools desactivado: el usuario lo abre manualmente con F12 o Ctrl+Shift+I
  // cuando lo necesita. Antes se abría solo en cada arranque (molesto).
  // if (!app.isPackaged) {
  //   mainWindow.webContents.openDevTools();
  // }
};

// Función auxiliar para búsqueda recursiva de archivos en el sistema de archivos
async function findFileRecursive(dir, fileName) {
  try {
    const entries = await fsp.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        const result = await findFileRecursive(fullPath, fileName);
        if (result) return result;
      } else if (entry.name.toLowerCase() === fileName.toLowerCase()) {
        return fullPath;
      }
    }
  } catch (error) {
    sendLog(`[MAIN] Error walking directory ${dir}: ` + error.message, 'WARN');
  }
  return null;
}

// Función para buscar rutas en la estructura mapeada
function searchInStructure(node, searchTerm) {
  // Si el nombre del nodo contiene el término de búsqueda
  if (node.name) {
    // Si el término parece un código (ej. "2.4.1"), buscar coincidencia exacta al inicio
    // Esto evita que "2.4.1" coincida con "4.2.4.1"
    const isCode = /^[0-9.]+$/.test(searchTerm);

    if (isCode) {
      // Verificar si empieza con el código seguido de un espacio o punto, o es igual
      // Ej: "2.4.1 " o "2.4.1." o "2.4.1"
      if (node.name.startsWith(searchTerm + ' ') ||
          node.name.startsWith(searchTerm + '.') ||
          node.name === searchTerm) {
        return node.path;
      }
    } else {
      // Búsqueda laxa para nombres normales
      if (node.name.includes(searchTerm)) {
        return node.path;
      }
    }
  }

  // Si tiene subdirectorios, buscar recursivamente en ellos
  if (node.subdirectories) {
    for (const key in node.subdirectories) {
      const result = searchInStructure(node.subdirectories[key], searchTerm);
      if (result) {
        return result; // Devolver la primera coincidencia encontrada
      }
    }
  }

  // Si no se encuentra en este nodo ni en sus hijos, devolver null
  return null;
}

// Manejar selección de directorio
ipcMain.handle('select-directory', async () => {
  console.log('Handling select-directory request');
  const result = await dialog.showOpenDialog({
    properties: ['openDirectory']
  });

  if (result.canceled) {
    console.log('Directory selection canceled');
    return null;
  }

  console.log('Selected directory:', result.filePaths[0]);
  return result.filePaths[0];
});

// Manejar diálogo para guardar archivo
ipcMain.handle('save-file-dialog', async (event, options = {}) => {
  console.log('Handling save-file-dialog request');

  const opcion = {
    title: options.title || 'Guardar archivo',
    defaultPath: options.defaultPath || undefined,
    filters: options.filters || [
      { name: 'Archivos de Excel', extensions: ['xlsx', 'xls'] },
      { name: 'Todos los archivos', extensions: ['*'] }
    ]
  };

  /* 📦1195 · El dialogo se abre POR DELANTE de la ventana: sin la ventana
     padre, en Windows el dialogo puede quedar DETRAS de la app y el Dueño
     ve que "no pasa nada". */
  const ventana = BrowserWindow.getFocusedWindow()
    || (event && event.sender ? BrowserWindow.fromWebContents(event.sender) : null)
    || mainWindow;
  const result = ventana
    ? await dialog.showSaveDialog(ventana, opcion)
    : await dialog.showSaveDialog(opcion);

  if (result.canceled) {
    console.log('File save dialog canceled');
    return null;
  }

  console.log('Selected file path:', result.filePath);
  return result.filePath;
});

// Manejar guardado de configuración
ipcMain.handle('save-config', async (event, config) => {
  try {
    console.log('========================================');
    console.log('[CONFIG][MAIN] save-config llamado');
    console.log(`[CONFIG][MAIN] Ruta de configuración: ${configPath}`);
    
    // Verificar estructura de companyPaths
    if (config.companyPaths) {
      console.log('[CONFIG][MAIN] companyPaths encontradas:');
      for (const [companyName, companyData] of Object.entries(config.companyPaths)) {
        console.log(`  - ${companyName}:`, {
          hasRoot: !!companyData.root,
          hasStructure: !!companyData.structure,
          hasStructureStructure: !!(companyData.structure?.structure),
          root: companyData.root
        });
      }
    } else {
      console.warn('[CONFIG][MAIN] companyPaths no encontrada en config');
    }
    
    console.log('[CONFIG][MAIN] Escribiendo archivo de configuración...');
    await fsp.writeFile(configPath, JSON.stringify(config, null, 2));
    console.log('[CONFIG][MAIN] Config saved successfully');
    console.log('========================================');
    return { success: true };
  } catch (error) {
    console.error('[CONFIG][MAIN][ERROR] Error saving config:', error);
    console.error('[CONFIG][MAIN][ERROR] Stack:', error.stack);
    return { success: false, error: error.message };
  }
});

// Manejar carga de configuración
ipcMain.handle('load-config', async () => {
  try {
    console.log('Loading config from:', configPath);
    const data = await fsp.readFile(configPath, 'utf8');
    const config = JSON.parse(data);
    console.log('Config loaded successfully');
    return config;
  } catch (error) {
    // Si el archivo no existe, devolver objeto vacío
    if (error.code === 'ENOENT') {
      console.log('Config file not found, returning empty object');
      return {};
    }
    console.error('Error loading config:', error);
    return {};
  }
});

// 📦103.A1.1 · IPC: leer NIT de una empresa desde config.json
// NO usa el peligroso save-config (que sobrescribe todo el config). Solo lee.
// Retorna { success: true, data: { nit: string|null } } o { success: false, error }.
ipcMain.handle('company-nit:get', async (event, args) => {
  try {
    if (!args || !args.companyKey) {
      return { success: false, error: { code: 'NO_COMPANY', message: 'companyKey requerido' } };
    }
    const nit = await companyConfigWriter.readCompanyNit(configPath, args.companyKey);
    return { success: true, data: { nit: nit } }; // nit es null si no existe
  } catch (error) {
    console.error('[COMPANY-NIT][GET] Error:', error);
    return { success: false, error: { code: 'READ_FAILED', message: error.message } };
  }
});

// 📦103.A1.1 · IPC: guardar NIT de una empresa en config.json
// Usa company-config-writer.writeCompanyNit() que internamente:
//   1. Normaliza el NIT (quita espacios, guiones, puntos)
//   2. Valida (9-15 dígitos)
//   3. Lee config.json
//   4. Hace backup .bak
//   5. Merge (solo actualiza nit, NO toca otros campos)
//   6. Escritura atómica (tmp + rename)
// NO usa el peligroso save-config. Evita el read-modify-write inseguro de la UI.
// Nota: la serialización global de escrituras concurrentes al mismo config.json
// queda fuera de A1.1 (es un riesgo de platform, no de A1.1).
ipcMain.handle('company-nit:set', async (event, args) => {
  try {
    if (!args || !args.companyKey) {
      return { success: false, error: { code: 'NO_COMPANY', message: 'companyKey requerido' } };
    }
    // writeCompanyNit ya retorna {success, data} o {success, false, error: {code, message}}
    return await companyConfigWriter.writeCompanyNit(configPath, args.companyKey, args.nit);
  } catch (error) {
    console.error('[COMPANY-NIT][SET] Error:', error);
    return { success: false, error: { code: 'WRITE_FAILED', message: error.message } };
  }
});

// ===============================
// 🔐 AUTH & COMPANIES (V1)
// ===============================
ipcMain.handle('auth-login-v1', async (event, payload = {}) => {
  try {
    const { email, password } = payload;
    if (!email || !password) {
      return { success: false, error: { code: 'INVALID_INPUT', message: 'Email y password son requeridos.' } };
    }

    const localDb = getDb();
    const normalizedEmail = String(email).trim().toLowerCase();
    const user = localDb.prepare('SELECT * FROM users WHERE lower(email) = ?').get(normalizedEmail);
    if (!user) {
      return { success: false, error: { code: 'USER_NOT_FOUND', message: 'Usuario no encontrado.' } };
    }
    if (user.status !== 'active') {
      return { success: false, error: { code: 'USER_INACTIVE', message: 'Usuario inactivo.' } };
    }
    if (!bcrypt.compareSync(String(password), user.password_hash)) {
      return { success: false, error: { code: 'INVALID_CREDENTIALS', message: 'Credenciales inválidas.' } };
    }

    const token = crypto.randomBytes(32).toString('hex');
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 8 * 60 * 60 * 1000);

    localDb.prepare(`
      INSERT INTO sessions (user_id, token, created_at, expires_at)
      VALUES (?, ?, ?, ?)
    `).run(user.id, token, now.toISOString(), expiresAt.toISOString());

    localDb.prepare('UPDATE users SET last_login_at = ? WHERE id = ?')
      .run(now.toISOString(), user.id);

    // Obtener empresas y roles del usuario
    const userCompanies = localDb.prepare(`
      SELECT c.company_key, c.display_name, r.name AS role
      FROM user_company_roles ucr
      JOIN companies c ON c.id = ucr.company_id
      JOIN roles r ON r.id = ucr.role_id
      WHERE ucr.user_id = ?
    `).all(user.id);

    // Validar sesión para obtener isAdmin (usando validateSession)
    const sessionCheck = validateSession(token);
    const isAdmin = sessionCheck.ok ? sessionCheck.user.isAdmin : false;

    console.log(`[AUTH] Login exitoso para ${email}, isAdmin: ${isAdmin}, companies: ${userCompanies.length}`);

    return {
      success: true,
      data: {
        token,
        user: {
          id: user.id,
          email: user.email,
          full_name: user.full_name,
          status: user.status,
          isAdmin: isAdmin,  // ← AGREGADO: isAdmin desde validateSession
          companies: userCompanies  // ← AGREGADO: companies dentro del user
        },
        companies: userCompanies  // ← Mantenido para compatibilidad
      }
    };
  } catch (error) {
    console.error('[AUTH] Error en login:', error);
    return { success: false, error: { code: 'AUTH_ERROR', message: error.message } };
  }
});

ipcMain.handle('auth-logout-v1', async (event, payload = {}) => {
  try {
    const { token } = payload;
    if (!token) {
      return { success: false, error: { code: 'INVALID_INPUT', message: 'Token requerido.' } };
    }
    const localDb = getDb();
    localDb.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return { success: true };
  } catch (error) {
    console.error('[AUTH] Error en logout:', error);
    return { success: false, error: { code: 'AUTH_ERROR', message: error.message } };
  }
});

ipcMain.handle('companies-sync-v1', async (event, payload = {}) => {
  try {
    const { token } = payload;
    const sessionCheck = validateSession(token);
    if (!sessionCheck.ok) {
      return { success: false, error: sessionCheck.error };
    }

    const config = readConfigSync();
    const companyPaths = config.companyPaths || {};
    companiesSyncInternal();
    return { success: true, data: { count: Object.keys(companyPaths).length } };
  } catch (error) {
    console.error('[COMPANIES] Error en sync:', error);
    return { success: false, error: { code: 'SYNC_ERROR', message: error.message } };
  }
});

// ===============================
// =============================================================================
// 📦1149 · HISTORIAL DE INGRESOS POR EMPRESA
// Lo alimenta la tarjeta "Continúa donde quedaste" de la pantalla de empresas
// (opción D). Son DOS handlers y no uno: leer es para pintar la pantalla y
// marcar es para el momento en que el usuario entra a una empresa.
// =============================================================================
ipcMain.handle('company-sessions-list-v1', async (event, payload = {}) => {
  try {
    const { token } = payload;
    const sessionCheck = validateSession(token);
    if (!sessionCheck.ok) return { success: false, error: sessionCheck.error };

    const email = String(sessionCheck.user.email || '').toLowerCase();
    const rows = getDb().prepare(
      'SELECT company_key, last_used_at FROM company_sessions WHERE user_email = ? ORDER BY last_used_at DESC'
    ).all(email);
    return { success: true, data: { sessions: rows } };
  } catch (error) {
    console.error('[COMPANY-SESSIONS] Error listando el historial:', error);
    return { success: false, error: { code: 'COMPANY_SESSIONS_LIST_ERROR', message: error.message } };
  }
});

ipcMain.handle('company-session-touch-v1', async (event, payload = {}) => {
  try {
    const { token, company_key } = payload;
    const sessionCheck = validateSession(token);
    if (!sessionCheck.ok) return { success: false, error: sessionCheck.error };

    const clave = String(company_key || '').trim();
    if (!clave) return { success: false, error: { code: 'INVALID_INPUT', message: 'Falta la empresa.' } };

    const email = String(sessionCheck.user.email || '').toLowerCase();
    const ahora = new Date().toISOString();
    getDb().prepare(
      `INSERT INTO company_sessions (user_email, company_key, last_used_at)
       VALUES (?, ?, ?)
       ON CONFLICT(user_email, company_key) DO UPDATE SET last_used_at = excluded.last_used_at`
    ).run(email, clave, ahora);
    return { success: true, data: { company_key: clave, last_used_at: ahora } };
  } catch (error) {
    console.error('[COMPANY-SESSIONS] Error guardando el ingreso:', error);
    return { success: false, error: { code: 'COMPANY_SESSION_TOUCH_ERROR', message: error.message } };
  }
});

// 👤 USERS & ASSIGNMENTS (V1)
// ===============================
ipcMain.handle('users-list-v1', async (event, payload = {}) => {
  try {
    const { token } = payload;
    const sessionCheck = validateSession(token);
    if (!sessionCheck.ok) return { success: false, error: sessionCheck.error };

    // Validar que el usuario tenga rol de administrador
    const adminCheck = requireAdmin(sessionCheck);
    if (!adminCheck.ok) return { success: false, error: adminCheck.error };

    const localDb = getDb();
    const users = localDb.prepare(`
      SELECT id, email, full_name, status, created_at, last_login_at
      FROM users
      ORDER BY id ASC
    `).all();

    return { success: true, data: { users } };
  } catch (error) {
    console.error('[USERS] Error listando usuarios:', error);
    return { success: false, error: { code: 'USERS_LIST_ERROR', message: error.message } };
  }
});

ipcMain.handle('users-create-v1', async (event, payload = {}) => {
  try {
    const { token, user } = payload;
    const sessionCheck = validateSession(token);
    if (!sessionCheck.ok) return { success: false, error: sessionCheck.error };

    if (!user || !user.email || !user.full_name || !user.password) {
      return { success: false, error: { code: 'INVALID_INPUT', message: 'Datos de usuario incompletos.' } };
    }

    const localDb = getDb();
    const email = String(user.email).trim().toLowerCase();
    const fullName = String(user.full_name).trim();
    const passwordHash = bcrypt.hashSync(String(user.password), 10);

    const exists = localDb.prepare('SELECT id FROM users WHERE lower(email) = ?').get(email);
    if (exists) {
      return { success: false, error: { code: 'EMAIL_EXISTS', message: 'El email ya existe.' } };
    }

    const result = localDb.prepare(`
      INSERT INTO users (email, full_name, password_hash, status, created_at)
      VALUES (?, ?, ?, 'active', ?)
    `).run(email, fullName, passwordHash, new Date().toISOString());

    return { success: true, data: { userId: result.lastInsertRowid } };
  } catch (error) {
    console.error('[USERS] Error creando usuario:', error);
    return { success: false, error: { code: 'USERS_CREATE_ERROR', message: error.message } };
  }
});

ipcMain.handle('users-update-v1', async (event, payload = {}) => {
  try {
    const { token, userId, patch } = payload;
    const sessionCheck = validateSession(token);
    if (!sessionCheck.ok) return { success: false, error: sessionCheck.error };

    if (!userId || !patch) {
      return { success: false, error: { code: 'INVALID_INPUT', message: 'userId y patch son requeridos.' } };
    }

    const localDb = getDb();
    const current = localDb.prepare('SELECT id, email FROM users WHERE id = ?').get(userId);
    if (!current) {
      return { success: false, error: { code: 'USER_NOT_FOUND', message: 'Usuario no encontrado.' } };
    }

    const updates = [];
    const params = [];

    if (patch.email) {
      const email = String(patch.email).trim().toLowerCase();
      const exists = localDb.prepare('SELECT id FROM users WHERE lower(email) = ? AND id != ?').get(email, userId);
      if (exists) {
        return { success: false, error: { code: 'EMAIL_EXISTS', message: 'El email ya existe.' } };
      }
      updates.push('email = ?');
      params.push(email);
    }

    if (patch.full_name) {
      updates.push('full_name = ?');
      params.push(String(patch.full_name).trim());
    }

    if (patch.status) {
      updates.push('status = ?');
      params.push(String(patch.status));
    }

    if (patch.password) {
      updates.push('password_hash = ?');
      params.push(bcrypt.hashSync(String(patch.password), 10));
    }

    if (updates.length === 0) {
      return { success: false, error: { code: 'NO_CHANGES', message: 'No hay cambios para aplicar.' } };
    }

    params.push(userId);
    localDb.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`).run(...params);
    return { success: true };
  } catch (error) {
    console.error('[USERS] Error actualizando usuario:', error);
    return { success: false, error: { code: 'USERS_UPDATE_ERROR', message: error.message } };
  }
});

ipcMain.handle('users-disable-v1', async (event, payload = {}) => {
  try {
    const { token, userId } = payload;
    const sessionCheck = validateSession(token);
    if (!sessionCheck.ok) return { success: false, error: sessionCheck.error };

    if (!userId) {
      return { success: false, error: { code: 'INVALID_INPUT', message: 'userId es requerido.' } };
    }

    const localDb = getDb();
    const result = localDb.prepare('UPDATE users SET status = ? WHERE id = ?').run('inactive', userId);
    if (result.changes === 0) {
      return { success: false, error: { code: 'USER_NOT_FOUND', message: 'Usuario no encontrado.' } };
    }
    return { success: true };
  } catch (error) {
    console.error('[USERS] Error desactivando usuario:', error);
    return { success: false, error: { code: 'USERS_DISABLE_ERROR', message: error.message } };
  }
});

ipcMain.handle('assignments-set-v1', async (event, payload = {}) => {
  try {
    const { token, assignments, replaceAllForUser = false } = payload;
    const sessionCheck = validateSession(token);
    if (!sessionCheck.ok) return { success: false, error: sessionCheck.error };

    if (!Array.isArray(assignments) || assignments.length === 0) {
      return { success: false, error: { code: 'INVALID_INPUT', message: 'assignments requeridos.' } };
    }

    const localDb = getDb();
    companiesSyncInternal();

    const findUser = localDb.prepare('SELECT id FROM users WHERE id = ?');
    const findCompany = localDb.prepare('SELECT id FROM companies WHERE company_key = ?');
    const findRole = localDb.prepare('SELECT id FROM roles WHERE lower(name) = lower(?)');
    const insertRole = localDb.prepare('INSERT OR IGNORE INTO roles (name) VALUES (?)');
    const deleteExisting = localDb.prepare('DELETE FROM user_company_roles WHERE user_id = ? AND company_id = ?');
    const deleteAllForUser = localDb.prepare('DELETE FROM user_company_roles WHERE user_id = ?');
    const insertAssignment = localDb.prepare(`
      INSERT OR IGNORE INTO user_company_roles (user_id, company_id, role_id)
      VALUES (?, ?, ?)
    `);

    const tx = localDb.transaction((items) => {
      if (replaceAllForUser) {
        const firstUserId = items[0]?.userId;
        if (firstUserId) {
          deleteAllForUser.run(firstUserId);
        }
      }
      items.forEach(item => {
        const userId = item.userId;
        const companyKey = String(item.companyKey || '').trim();
        const roleName = String(item.role || '').replace(/\s+/g, ' ').trim();

        if (!userId || !companyKey || !roleName) {
          throw new Error('Asignación inválida: userId, companyKey y role son requeridos.');
        }

        const user = findUser.get(userId);
        if (!user) throw new Error(`Usuario no encontrado: ${userId}`);

        const company = findCompany.get(companyKey);
        if (!company) throw new Error(`Empresa no encontrada: ${companyKey}`);

        let role = findRole.get(roleName);
        if (!role) {
          insertRole.run(roleName);
          role = findRole.get(roleName);
        }
        if (!role) throw new Error(`Rol no encontrado: ${roleName}`);

        deleteExisting.run(user.id, company.id);
        insertAssignment.run(user.id, company.id, role.id);
      });
    });

    tx(assignments);
    return { success: true };
  } catch (error) {
    console.error('[ASSIGNMENTS] Error asignando:', error);
    return { success: false, error: { code: 'ASSIGNMENTS_ERROR', message: error.message } };
  }
});

// Módulos explícitos por usuario (sección "Módulos permitidos" del modal
// Gestión de Usuario). Vacío = rige la matriz por rol (sin cambio de conducta).
// Solo admin global puede leer/escribir los de otros usuarios.
const MODULOS_VALIDOS = [
  'Recursos', 'Gestión Integral', 'Gestión de la Salud', 'Gestión de Peligros y Riesgos',
  'Gestión de Amenazas', 'Verificación', 'Mejoramiento',
  'Selección y Contratación', 'Gestión del Personal'
];

ipcMain.handle('users-get-modulos', async (event, payload = {}) => {
  try {
    const { token, userId } = payload;
    const sessionCheck = validateSession(token);
    if (!sessionCheck.ok) return { success: false, error: sessionCheck.error };
    if (!userId) {
      return { success: false, error: { code: 'INVALID_INPUT', message: 'userId es requerido.' } };
    }
    const me = sessionCheck.user || {};
    const targetId = Number(userId);
    if (targetId !== Number(me.id) && !me.isAdmin) {
      return { success: false, error: { code: 'PERMISSION_DENIED', message: 'Solo el administrador puede ver los módulos de otros usuarios.' } };
    }
    const localDb = getDb();
    const rows = localDb.prepare('SELECT modulo, permitido FROM usuario_modulos WHERE user_id = ?').all(targetId);
    const modulos = {};
    rows.forEach(r => { modulos[r.modulo] = r.permitido === 1; });
    return { success: true, data: { modulos, tieneExplicitos: rows.length > 0 } };
  } catch (error) {
    console.error('[USERS] Error leyendo módulos:', error);
    return { success: false, error: { code: 'USERS_MODULOS_ERROR', message: error.message } };
  }
});

ipcMain.handle('users-set-modulos', async (event, payload = {}) => {
  try {
    const { token, userId, modulos } = payload;
    const sessionCheck = validateSession(token);
    if (!sessionCheck.ok) return { success: false, error: sessionCheck.error };
    const me = sessionCheck.user || {};
    if (!me.isAdmin) {
      return { success: false, error: { code: 'PERMISSION_DENIED', message: 'Solo el administrador global puede cambiar módulos.' } };
    }
    if (!userId || !modulos || typeof modulos !== 'object') {
      return { success: false, error: { code: 'INVALID_INPUT', message: 'userId y modulos son requeridos.' } };
    }
    const localDb = getDb();
    const target = localDb.prepare('SELECT id FROM users WHERE id = ?').get(Number(userId));
    if (!target) {
      return { success: false, error: { code: 'USER_NOT_FOUND', message: 'Usuario no encontrado.' } };
    }
    const tx = localDb.transaction((entries) => {
      localDb.prepare('DELETE FROM usuario_modulos WHERE user_id = ?').run(Number(userId));
      const ins = localDb.prepare('INSERT INTO usuario_modulos (user_id, modulo, permitido) VALUES (?, ?, ?)');
      entries.forEach(([mod, val]) => {
        if (!MODULOS_VALIDOS.includes(mod)) throw new Error('Módulo inválido: ' + mod);
        ins.run(Number(userId), mod, val ? 1 : 0);
      });
    });
    tx(Object.entries(modulos));
    return { success: true };
  } catch (error) {
    console.error('[USERS] Error guardando módulos:', error);
    return { success: false, error: { code: 'USERS_MODULOS_ERROR', message: error.message } };
  }
});

ipcMain.handle('assignments-list-v1', async (event, payload = {}) => {
  try {
    const { token } = payload;
    const sessionCheck = validateSession(token);
    if (!sessionCheck.ok) return { success: false, error: sessionCheck.error };

    const localDb = getDb();
    const sessionUserId = sessionCheck.session.user_id;
    const rows = localDb.prepare(`
      SELECT
        u.id AS user_id,
        u.email AS user_email,
        u.full_name AS user_full_name,
        c.company_key AS company_key,
        c.display_name AS company_name,
        r.name AS role
      FROM user_company_roles ucr
      JOIN users u ON u.id = ucr.user_id
      JOIN companies c ON c.id = ucr.company_id
      JOIN roles r ON r.id = ucr.role_id
      WHERE u.id = ?
      ORDER BY u.id ASC, c.company_key ASC
    `).all(sessionUserId);

    return { success: true, data: { assignments: rows } };
  } catch (error) {
    console.error('[ASSIGNMENTS] Error listando:', error);
    return { success: false, error: { code: 'ASSIGNMENTS_LIST_ERROR', message: error.message } };
  }
});

ipcMain.handle('assignments-list-by-user-v1', async (event, payload = {}) => {
  try {
    const { token, userId } = payload;
    const sessionCheck = validateSession(token);
    if (!sessionCheck.ok) return { success: false, error: sessionCheck.error };

    if (!userId) {
      return { success: false, error: { code: 'INVALID_INPUT', message: 'userId es requerido.' } };
    }

    const localDb = getDb();
    const rows = localDb.prepare(`
      SELECT
        c.company_key AS company_key,
        c.display_name AS company_name,
        r.name AS role
      FROM user_company_roles ucr
      JOIN companies c ON c.id = ucr.company_id
      JOIN roles r ON r.id = ucr.role_id
      WHERE ucr.user_id = ?
      ORDER BY c.company_key ASC
    `).all(userId);

    return { success: true, data: { assignments: rows } };
  } catch (error) {
    console.error('[ASSIGNMENTS] Error listando por usuario:', error);
    return { success: false, error: { code: 'ASSIGNMENTS_LIST_ERROR', message: error.message } };
  }
});

// ============================================================
// ============================================================
// F3.B — Google Gmail reader (Bandeja Integrada) — Bandeja Integrada
// ============================================================
// Lee correos reales de Gmail usando los tokens OAuth de F3.A.
const googleGmail = require('./shared/google-gmail');

ipcMain.handle('google-gmail:list-inbox', async (event, options) => {
  try {
    var configPath = getGoogleConfigPath();
    var result = await googleGmail.listInbox(Object.assign({ configPath: configPath }, options || {}));
    return result;
  } catch (e) {
    console.error('[GoogleGmail] Error en listInbox:', e);
    return { success: false, error: e.message };
  }
});

ipcMain.handle('google-gmail:get-message', async (event, messageId) => {
  try {
    var configPath = getGoogleConfigPath();
    var result = await googleGmail.getMessage(messageId, { configPath: configPath });
    return result;
  } catch (e) {
    console.error('[GoogleGmail] Error en getMessage:', e);
    return { success: false, error: e.message };
  }
});

// google-gmail:mark-read — el handler unificado está más abajo (F1-Feature3 con options)

// F4-fix — Obtiene el email del usuario Gmail conectado (para mostrar en el switch
// de Configuración y en el header de Bandeja Integrada como indicador).
ipcMain.handle('google-gmail:get-profile', async () => {
  try {
    var configPath = getGoogleConfigPath();
    var googleGmail = require('./shared/google-gmail');
    var result = await googleGmail.getProfile(configPath);
    return result;
  } catch (e) {
    console.error('[GoogleGmail] Error en getProfile:', e);
    return { success: false, error: e.message };
  }
});

// F1.B — Enviar un correo via Gmail API (Reply / Reply all / Forward / Nuevo).
// Construye el raw MIME y lo envía. Después del envío, refresca el cache SQLite.
ipcMain.handle('google-gmail:send-message', async (event, options) => {
  try {
    var configPath = getGoogleConfigPath();
    var result = await googleGmail.sendMessage(Object.assign({ configPath: configPath }, options || {}));
    // Si el envío fue OK y tenemos threadId, marcar como SENT en el cache
    // (el background sync va a traer el nuevo mensaje al cache igual)
    return result;
  } catch (e) {
    console.error('[GoogleGmail] Error en sendMessage:', e);
    return { success: false, error: e.message };
  }
});

// F1-Feature1 — Listar labels de Gmail (en vivo, no del cache).
ipcMain.handle('google-gmail:list-labels', async (event) => {
  try {
    var configPath = getGoogleConfigPath();
    var result = await googleGmail.listLabels(configPath);
    return result;
  } catch (e) {
    console.error('[google-gmail] Error en list-labels:', e);
    return { success: false, error: e.message };
  }
});

// F1-Feature5 — Descargar un adjunto de un mensaje.
ipcMain.handle('google-gmail:download-attachment', async (event, options) => {
  try {
    // 📦753-fix2 — Caché en disco: cada adjunto (incluidas las imágenes en línea,
    // como la firma) se descarga UNA sola vez. Antes, cada render del lector volvía
    // a pedirlo a la API y, como el rate limiter es de 40 req/min y el sync lo
    // consume, la imagen tardaba ~10s en aparecer. La segunda vez es instantánea.
    var cacheDir = path.join(app.getPath('userData'), 'email-attachments',
      String(options.messageId || 'sin-mensaje'));
    var cacheFile = path.join(cacheDir, String(options.attachmentId || 'sin-id') + '.b64');
    try {
      if (fs.existsSync(cacheFile)) {
        var cachedB64 = fs.readFileSync(cacheFile, 'utf8');
        if (cachedB64) {
          return { success: true, data: { data: cachedB64, cached: true } };
        }
      }
    } catch (cacheReadErr) {
      console.warn('[google-gmail] No se pudo leer el cache de adjunto:', cacheReadErr.message);
    }

    var configPath = getGoogleConfigPath();
    var result = await googleGmail.downloadAttachment(options.messageId, options.attachmentId, configPath);
    if (result && result.success && result.data && result.data.data) {
      try {
        fs.mkdirSync(cacheDir, { recursive: true });
        fs.writeFileSync(cacheFile, result.data.data, 'utf8');
      } catch (cacheWriteErr) {
        console.warn('[google-gmail] No se pudo cachear el adjunto:', cacheWriteErr.message);
      }
    }
    return result;
  } catch (e) {
    console.error('[google-gmail] Error en download-attachment:', e);
    return { success: false, error: e.message };
  }
});

// F1-Feature3 — Archivar thread (remove label INBOX).
ipcMain.handle('google-gmail:archive-thread', async (event, options) => {
  try {
    var configPath = getGoogleConfigPath();
    var auth = await googleAuth.getAuthorizedClient(configPath);
    if (!auth) {
      return { success: false, error: 'No autorizado' };
    }
    var gmail = googleAuth.getGmailClient(auth);
    var threadId = options.threadId;
    // Rate limiter global + retry con exponential backoff
    await googleGmail.GmailRateLimiter.run(function () {
      return googleGmail.withRetry(function () {
        return gmail.users.threads.modify({
          userId: 'me',
          id: threadId,
          requestBody: { removeLabelIds: ['INBOX'] }
        });
      }, { maxRetries: 3, baseDelay: 1000 });
    });
    // Actualizar cache: cambiar folder a ARCHIVED (no INBOX ni SENT)
    try {
      emailDb.getDb && emailDb.getDb().prepare('UPDATE email_threads SET folder = ? WHERE id = ?').run('ARCHIVED', threadId);
    } catch (dbErr) {}
    return { success: true };
  } catch (e) {
    console.error('[google-gmail] Error en archive-thread:', e);
    return { success: false, error: e.message };
  }
});

// F1-Feature3 — Marcar thread como leído (en Gmail API).
ipcMain.handle('google-gmail:mark-thread-read', async (event, options) => {
  try {
    var configPath = getGoogleConfigPath();
    var auth = await googleAuth.getAuthorizedClient(configPath);
    if (!auth) {
      return { success: false, error: 'No autorizado' };
    }
    var gmail = googleAuth.getGmailClient(auth);
    var threadId = options.threadId;
    // Rate limiter global + retry con exponential backoff
    await googleGmail.GmailRateLimiter.run(function () {
      return googleGmail.withRetry(function () {
        return gmail.users.threads.modify({
          userId: 'me',
          id: threadId,
          requestBody: { removeLabelIds: ['UNREAD'] }
        });
      }, { maxRetries: 3, baseDelay: 1000 });
    });
    try {
      // 🐛bug-fix — Usar helper que actualiza has_unread del thread Y label_ids de
      // los messages. Antes solo se actualizaba has_unread (correcto para este
      // handler que SI recibe threadId), pero faltaba sincronizar label_ids.
      emailDb.propagateUnreadChange && emailDb.propagateUnreadChange(threadId, false);
    } catch (dbErr) {}
    return { success: true };
  } catch (e) {
    console.error('[google-gmail] Error en mark-thread-read:', e);
    return { success: false, error: e.message };
  }
});

// ============================================================
// 📦 Bandeja Integrada — Email cache (SQLite) — Fase 0
// ============================================================
// 3 IPCs nuevos: sync-inbox (Gmail → SQLite), get-threads (lee de SQLite),
// get-cache-stats (totales para el footer). Inspirado en el patrón
// driver de Mail-0/Zero pero usando IPC + SQLite directo.
const emailDb = require('./main/email-db');
const emailSync = require('./main/email-sync');

// Sincroniza el inbox desde Gmail al cache SQLite
ipcMain.handle('email-cache:sync-inbox', async (event, options) => {
  try {
    var configPath = getGoogleConfigPath();
    // 📦748 — Timeout de seguridad. Si el sync se cuelga (red, rate limit, refresh
    // colgado), la promesa nunca resolvía → la UI quedaba en skeleton infinito.
    // Con esto SIEMPRE devolvemos algo dentro de 120s.
    var result = await Promise.race([
      emailSync.syncInbox(Object.assign({ configPath: configPath, log: sendLog }, options || {})),
      new Promise(function (resolve) {
        setTimeout(function () {
          resolve({ success: false, error: 'El sync tardó más de 120s sin responder. Reintentá o revisá la conexión.' });
        }, 120000);
      })
    ]);
    return result;
  } catch (e) {
    console.error('[email-cache] Error en sync-inbox:', e);
    return { success: false, error: e.message };
  }
});

// Lee los threads del cache SQLite (instantáneo, sin API call)
ipcMain.handle('email-cache:get-threads', async (event, options) => {
  try {
    var threads = emailDb.getThreadsFromCache(options || {});
    return { success: true, data: threads };
  } catch (e) {
    console.error('[email-cache] Error en get-threads:', e);
    return { success: false, error: e.message };
  }
});

// 📦755 — Cuenta los threads del cache para una carpeta/filtro. La Bandeja la usa
// para mostrar "Mostrando 25 de 137" y saber si todavía quedan correos por traer.
ipcMain.handle('email-cache:count-threads', async (event, options) => {
  try {
    var total = emailDb.countThreadsFromCache(options || {});
    return { success: true, data: { total: total } };
  } catch (e) {
    console.error('[email-cache] Error en count-threads:', e);
    return { success: false, error: e.message };
  }
});

// 📦755 — Estado de paginación de una carpeta (nextPageToken guardado por el sync).
// Lo usa la Bandeja para saber si Gmail todavía tiene páginas más viejas.
ipcMain.handle('email-cache:get-sync-state', async (event, folder) => {
  try {
    var state = emailDb.getSyncState(folder || 'INBOX');
    return { success: true, data: state };
  } catch (e) {
    console.error('[email-cache] Error en get-sync-state:', e);
    return { success: false, error: e.message };
  }
});

// Lee un thread completo con todos sus mensajes
ipcMain.handle('email-cache:get-thread', async (event, threadId) => {
  try {
    var thread = emailDb.getThreadFromCache(threadId);
    var messages = emailDb.getMessagesFromCache(threadId);
    return { success: true, data: { thread: thread, messages: messages } };
  } catch (e) {
    console.error('[email-cache] Error en get-thread:', e);
    return { success: false, error: e.message };
  }
});

// F1-Feature5 — Obtener adjuntos de un mensaje desde el cache local
ipcMain.handle('email-cache:get-attachments', async (event, messageId) => {
  try {
    var attachments = emailDb.getAttachmentsByMessage(messageId);
    return { success: true, data: attachments };
  } catch (e) {
    console.error('[email-cache] Error en get-attachments:', e);
    return { success: false, error: e.message };
  }
});

// Estadísticas del cache (para mostrar en el footer "X correos")
ipcMain.handle('email-cache:get-stats', async () => {
  try {
    var stats = emailDb.getCacheStats();
    return { success: true, data: stats };
  } catch (e) {
    console.error('[email-cache] Error en get-stats:', e);
    return { success: false, error: e.message };
  }
});

// F1-Feature1 — Obtener los labels de Gmail del cache SQLite
ipcMain.handle('email-cache:get-labels', async (event, connectionId) => {
  try {
    var labels = emailDb.getLabelsFromCache(connectionId || null);
    return { success: true, data: labels };
  } catch (e) {
    console.error('[email-cache] Error en get-labels:', e);
    return { success: false, error: e.message };
  }
});

// F1-Feature3 (preparación) — Marcar mensaje como leído en Gmail + cache
ipcMain.handle('google-gmail:mark-read', async (event, options) => {
  try {
    var configPath = getGoogleConfigPath();
    var auth = await googleAuth.getAuthorizedClient(configPath);
    if (!auth) {
      return { success: false, error: 'No autorizado' };
    }
    var gmail = googleAuth.getGmailClient(auth);
    var messageId = options.messageId;
    var markAsRead = options.read !== false;  // default: marcar como leído
    // Retry con exponential backoff para rate limiting
    var modifyRes = await withRetry(function () {
      return gmail.users.messages.modify({
        userId: 'me',
        id: messageId,
        requestBody: markAsRead
          ? { removeLabelIds: ['UNREAD'] }
          : { addLabelIds: ['UNREAD'] }
      });
    }, { maxRetries: 3, baseDelay: 1000 });
    // Actualizar cache local: has_unread
    try {
      // 🐛bug-fix — El parametro `messageId` que llega es realmente un threadId
      // (ver renderer.js:4488: "usamos el threadId como messageId"). El codigo
      // anterior hacia un subquery `WHERE id = ?` sobre email_messages, que
      // nunca encontraba nada, asi que has_unread NUNCA se actualizaba. Ahora
      // el helper propaga correctamente el cambio a has_unread + label_ids.
      if (markAsRead) {
        emailDb.propagateUnreadChange && emailDb.propagateUnreadChange(messageId, false);
      } else {
        emailDb.propagateUnreadChange && emailDb.propagateUnreadChange(messageId, true);
      }
    } catch (dbErr) {
      // No crítico
    }
    return { success: true, data: { id: modifyRes.data.id, labelIds: modifyRes.data.labelIds } };
  } catch (e) {
    console.error('[google-gmail] Error en mark-read:', e);
    return { success: false, error: e.message };
  }
});

// ============================================================
// F3.C — Google Calendar sync (lectura/escritura desde Bandeja Integrada)
// ============================================================
// Reutiliza el cliente OAuth2 ya autorizado por F3.A. El scope de Calendar
// ya está en shared/google-auth.js (línea 82), no requiere re-autorización.
//   - list   → trae eventos de Google Calendar en un rango de tiempo
//   - create → crea evento en Google Calendar, devuelve googleEventId
//   - update → actualiza evento existente
//   - delete → elimina evento
//   - sync   → sync completo (pull + deduplicación por googleEventId)
const googleCalendar = require('./shared/google-calendar');

ipcMain.handle('google-calendar:list', async (event, options) => {
  try {
    var configPath = getGoogleConfigPath();
    var result = await googleCalendar.listEvents(
      configPath,
      options && options.timeMin,
      options && options.timeMax
    );
    return result;
  } catch (err) {
    sendLog('[MAIN] google-calendar:list error: ' + (err.message || err), 'ERROR');
    return { success: false, error: err.message || 'Error listando eventos de Calendar' };
  }
});

// 📦646-fix12 — Traer UN evento de Google por su ID. Safety net para el
// edit modal cuando K+AIR no tiene attendees pero Google sí.
ipcMain.handle('google-calendar:get', async (event, googleEventId) => {
  try {
    var configPath = getGoogleConfigPath();
    var result = await googleCalendar.getEvent(configPath, googleEventId);
    return result;
  } catch (err) {
    sendLog('[MAIN] google-calendar:get error: ' + (err.message || err), 'ERROR');
    return { success: false, error: err.message || 'Error trayendo evento de Calendar' };
  }
});

ipcMain.handle('google-calendar:create', async (event, ev) => {
  try {
    var configPath = getGoogleConfigPath();
    var result = await googleCalendar.createEvent(configPath, ev || {});
    return result;
  } catch (err) {
    sendLog('[MAIN] google-calendar:create error: ' + (err.message || err), 'ERROR');
    return { success: false, error: err.message || 'Error creando evento en Calendar' };
  }
});

ipcMain.handle('google-calendar:update', async (event, payload) => {
  try {
    var configPath = getGoogleConfigPath();
    var googleEventId = payload && payload.googleEventId;
    var ev = payload && payload.event;
    if (!googleEventId) return { success: false, error: 'Falta googleEventId' };
    var result = await googleCalendar.updateEvent(configPath, googleEventId, ev || {});
    return result;
  } catch (err) {
    sendLog('[MAIN] google-calendar:update error: ' + (err.message || err), 'ERROR');
    return { success: false, error: err.message || 'Error actualizando evento en Calendar' };
  }
});

ipcMain.handle('google-calendar:delete', async (event, googleEventId) => {
  try {
    var configPath = getGoogleConfigPath();
    var result = await googleCalendar.deleteEvent(configPath, googleEventId);
    return result;
  } catch (err) {
    sendLog('[MAIN] google-calendar:delete error: ' + (err.message || err), 'ERROR');
    return { success: false, error: err.message || 'Error eliminando evento en Calendar' };
  }
});

ipcMain.handle('google-calendar:sync', async (event, options) => {
  try {
    var configPath = getGoogleConfigPath();
    var result = await googleCalendar.syncFromGoogle(configPath, options || {});
    return result;
  } catch (err) {
    sendLog('[MAIN] google-calendar:sync error: ' + (err.message || err), 'ERROR');
    return { success: false, error: err.message || 'Error sincronizando con Calendar' };
  }
});

// 📦600 — Responder a una invitación de Google Calendar (Sí / No / Tal vez).
// Llama a events.patch con el responseStatus del attendee que matchea el userEmail.
ipcMain.handle('google-calendar:respond', async (event, payload) => {
  try {
    var configPath = getGoogleConfigPath();
    var googleEventId = payload && payload.googleEventId;
    var responseStatus = payload && payload.responseStatus;
    var userEmail = payload && payload.userEmail;
    var result = await googleCalendar.respondToEvent(
      configPath, googleEventId, responseStatus, userEmail
    );
    return result;
  } catch (err) {
    sendLog('[MAIN] google-calendar:respond error: ' + (err.message || err), 'ERROR');
    return { success: false, error: err.message || 'Error respondiendo al evento' };
  }
});

// 📦602 — Recibe un .ics (texto), lo parsea, crea/actualiza el evento en
// Google Calendar y responde al organizador. Usado cuando el user hace
// click en Sí/No/Tal vez desde el banner dentro del email viewer.
ipcMain.handle('google-calendar:upsert-from-ics', async (event, payload) => {
  try {
    var configPath = getGoogleConfigPath();
    var icsText = payload && payload.icsText;
    var responseStatus = payload && payload.responseStatus;
    var userEmail = payload && payload.userEmail;
    var result = await googleCalendar.upsertFromIcs(
      configPath, icsText, responseStatus, userEmail
    );
    return result;
  } catch (err) {
    sendLog('[MAIN] google-calendar:upsert-from-ics error: ' + (err.message || err), 'ERROR');
    return { success: false, error: err.message || 'Error procesando el ICS' };
  }
});

// ============================================================
// F3.A — Google OAuth (Calendar + Gmail) — Bandeja Integrada
// ============================================================
// Flujo:
//   1. UI llama a google-oauth:start → devuelve { authUrl, port, ... }
//   2. UI abre authUrl en browser externo y arranca el callback server
//   3. Browser redirige a http://127.0.0.1:port/oauth2callback?code=XXX
//   4. UI llama a google-oauth:exchange con el code capturado
//   5. Tokens se persisten en config.json
const googleAuth = require('./shared/google-auth');
const googleTokens = require('./shared/google-tokens');

// Estado en memoria del flow activo (1 solo a la vez)
let googleAuthFlowState = null;

function getGoogleConfigPath() {
  if (!app || !app.getPath) return null;
  return path.join(app.getPath('userData'), 'config.json');
}

// Inicia el flow: genera la URL de autorización y arranca el callback server.
ipcMain.handle('google-oauth:start', async () => {
  try {
    if (googleAuthFlowState) {
      return { success: false, error: 'Ya hay un flow de autorización activo. Esperá o cancelá.' };
    }

    // 📦868 — Las credenciales de Google son de la APLICACIÓN, no del usuario: viven
    // embebidas en `shared/google-oauth-config.js` y llegan hasta acá por
    // `googleAuth.available`. Cada persona y cada cliente conecta su PROPIA cuenta
    // con ese mismo par, como cualquier botón "iniciar sesión con Google".
    //
    // Este guard NO debería dispararse nunca en una instalación normal. Queda para
    // que, si la app se construyó sin las credenciales pegadas, el usuario no vea
    // un error técnico de Google: la vista consulta `available` y ni siquiera
    // muestra el botón. El detalle va al log, que es donde lo lee quien administra.
    if (!googleAuth.available) {
      console.error('[GoogleOAuth] Esta instalación se construyó sin credenciales de Google. Pegá el client_id en shared/google-oauth-config.js y reconstruí el instalador.');
      sendLog('[GoogleOAuth] Instalación sin credenciales de Google (ver shared/google-oauth-config.js)', 'ERROR');
      return { success: false, error: 'No pudimos conectar tu correo en este momento. Contactá al administrador de K+AIR.', faltaConfig: true };
    }

    const flow = googleAuth.startAuth();
    const callbackServer = googleAuth.createCallbackServer(flow.port);

    googleAuthFlowState = {
      verifier: flow.verifier,
      expectedState: flow.state,
      configPath: getGoogleConfigPath(),
      server: callbackServer
    };

    return {
      success: true,
      data: {
        authUrl: flow.authUrl,
        port: flow.port,
        redirectUri: flow.redirectUri
      }
    };
  } catch (e) {
    sendLog('[GoogleOAuth] Error en start: ' + (e && e.message ? e.message : e), 'ERROR');
    console.error('[GoogleOAuth] Error en start:', e);
    return { success: false, error: e.message || 'Error iniciando OAuth' };
  }
});

// Espera el callback del browser (Google redirige a 127.0.0.1:port/?code=XXX).
ipcMain.handle('google-oauth:await-callback', async () => {
  if (!googleAuthFlowState) {
    return { success: false, error: 'No hay un flow activo. Llamá a google-oauth:start primero.' };
  }
  try {
    const { code, state, error } = await googleAuthFlowState.server.promise;
    if (error) {
      googleAuthFlowState = null;
      return { success: false, error: error };
    }
    if (!code) {
      googleAuthFlowState = null;
      return { success: false, error: 'No se recibió code en el callback' };
    }
    return { success: true, data: { code, state } };
  } catch (e) {
    sendLog('[GoogleOAuth] Error en await-callback: ' + (e && e.message ? e.message : e), 'ERROR');
    console.error('[GoogleOAuth] Error en await-callback:', e);
    return { success: false, error: e.message };
  }
});

// Intercambia el code por tokens (access + refresh) y los persiste.
ipcMain.handle('google-oauth:exchange', async (event, payload) => {
  if (!googleAuthFlowState) {
    return { success: false, error: 'No hay un flow activo.' };
  }
  try {
    const result = await googleAuth.exchangeCode({
      code: payload.code,
      verifier: googleAuthFlowState.verifier,
      expectedState: googleAuthFlowState.expectedState,
      actualState: payload.state,
      configPath: googleAuthFlowState.configPath
    });
    // Limpiar el flow
    try { googleAuthFlowState.server.close(); } catch (e) {}
    googleAuthFlowState = null;
    return result;
  } catch (e) {
    // 📦868 — `console.error` NO alcanza: el log de archivo es lo único que sobrevive
    // al cierre de la app, y sin esto un fallo de canje no deja rastro en ningún lado.
    sendLog('[GoogleOAuth] Error en exchange: ' + (e && e.message ? e.message : e), 'ERROR');
    console.error('[GoogleOAuth] Error en exchange:', e);
    return { success: false, error: e.message };
  }
});

// Cancela el flow activo.
ipcMain.handle('google-oauth:cancel', async () => {
  if (!googleAuthFlowState) {
    return { success: true, data: { cancelled: false } };
  }
  try { googleAuthFlowState.server.close(); } catch (e) {}
  googleAuthFlowState = null;
  return { success: true, data: { cancelled: true } };
});

// Devuelve el estado de la conexión (si hay tokens válidos guardados).
ipcMain.handle('google-oauth:status', async () => {
  const configPath = getGoogleConfigPath();
  const tokens = googleTokens.loadTokens(configPath);
  // 📦747 — Validación real: hasValidTokens() solo mira si existe refresh_token
  // (asume sesión válida), pero el refresh_token puede estar revocado o expirado
  // (apps OAuth en modo "Testing": expiran a los 7 días). getAuthorizedClient()
  // intenta refrescar el access_token y devuelve null si ya no sirve.
  //
  // Dos conceptos SEPARADOS (importante):
  //   connected  = hay una cuenta vinculada (tokens guardados) → la app puede
  //                mostrar el cache real de correos aunque el sync falle.
  //   tokenValid = los tokens funcionan AHORA → solo esto permite sincronizar.
  var auth = null;
  if (tokens && tokens.access_token) {
    try { auth = await googleAuth.getAuthorizedClient(configPath); }
    catch (e) { auth = null; }
  }
  const hasTokens = !!(tokens && tokens.access_token);
  const tokenValid = !!auth;
  return {
    success: true,
    data: {
      connected: hasTokens,
      tokenValid: tokenValid,
      // 📦868 — ¿esta instalación puede iniciar el flujo de Google? La vista lo
      // usa para no mostrar un botón "Conectar Gmail" que no puede funcionar.
      // Con las credenciales embebidas da true siempre.
      available: !!googleAuth.available,
      hasRefreshToken: !!(tokens && tokens.refresh_token),
      expiryDate: tokens ? tokens.expiry_date : null,
      savedAt: tokens ? tokens.savedAt : null,
      needsReauth: hasTokens && !tokenValid
    }
  };
});

// Desconecta (borra los tokens guardados).
ipcMain.handle('google-oauth:disconnect', async () => {
  const configPath = getGoogleConfigPath();
  const ok = googleTokens.clearTokens(configPath);
  return { success: ok };
});

// 🔐 Credenciales del login recordadas ("Recordar mis datos").
//
// Antes iban a localStorage en TEXTO PLANO. Ahora van cifradas a auth-credentials.enc
// con safeStorage, el mismo mecanismo de shared/google-tokens.js. La API del módulo
// deriva la ruta del configPath, así que acá solo hace falta pasarle ese path.
const authCredentials = require('./main/auth-credentials');

function getAuthCredentialsPath() {
  if (!app || !app.getPath) return null;
  return path.join(app.getPath('userData'), 'config.json');
}

ipcMain.handle('auth-credentials:save', async (event, payload = {}) => {
  try {
    const ok = authCredentials.saveCredentials(getAuthCredentialsPath(), {
      email: payload.email,
      password: payload.password
    });
    // success:false NO es un error grave: significa que safeStorage no está disponible y
    // por tanto no se guardó nada cifrado. El renderer debe avisar en vez de fingir.
    return { success: !!ok, cifrado: ok };
  } catch (error) {
    console.error('[MAIN][auth-credentials:save]', error);
    return { success: false, cifrado: false, error: error.message };
  }
});

ipcMain.handle('auth-credentials:load', async () => {
  try {
    return { success: true, credentials: authCredentials.loadCredentials(getAuthCredentialsPath()) };
  } catch (error) {
    console.error('[MAIN][auth-credentials:load]', error);
    return { success: false, credentials: null };
  }
});

ipcMain.handle('auth-credentials:clear', async () => {
  try {
    return { success: authCredentials.clearCredentials(getAuthCredentialsPath()) };
  } catch (error) {
    console.error('[MAIN][auth-credentials:clear]', error);
    return { success: false };
  }
});

// F3.A — Abre una URL en el browser externo del usuario. Usado por el
// flow OAuth de Gmail para mostrar la pantalla de consentimiento de Google.
ipcMain.on('open-external-url', async (event, url) => {
  if (typeof url === 'string' && (url.startsWith('http://') || url.startsWith('https://'))) {
    await shell.openExternal(url);
  }
});

// Manejar la obtención de la versión de la aplicación
ipcMain.handle('get-app-version', async () => {
  try {
    console.log('Handling get-app-version request');
    return app.getVersion();
  } catch (error) {
    console.error('Error getting app version:', error);
    // (P2-5 audit-2026-09-10) Antes retornaba '1.0.0' como fallback. Eso era
    // PELIGROSO porque el updater podía pensar que el cliente estaba en una
    // versión muy vieja y forzar un update innecesario. Ahora retornamos
    // string vacío para que el caller (renderer) decida cómo manejarlo.
    return '';
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 📦873 · Consentimiento de términos y datos personales (Ley 1581 de 2012)
// Tres canales: estado (fail-open), registro (histórico, una fila por
// aceptación) y salida (rechazo → cerrar la app). El estado devuelve null en
// cualquier error de infraestructura para no bloquear el arranque.
// Versión del documento legal que la app está mostrando. Es la ÚNICA fuente de
// verdad del gate: si cambia el texto legal, sube esto y el gate vuelve a
// preguntar una vez a todo el mundo.
//
// Antes se leía `cfg.consentDocumentVersion`, una clave de config.json que NADIE
// escribía: siempre caía en 'v1'. Con eso, editar el texto legal no re-preguntaba
// nada, y en cambio cada bump de versión de la app sí lo hacía (comparando
// `app_version`): exactamente al revés de lo que corresponde. Y `version_terminos`,
// `version_privacidad` y `texto_hash` se guardaban en cada aceptación y NO LOS
// LEÍA NADIE.
//
// `main/test-consent-version-898.js` ata esta constante a las del renderer y a la
// "Versión" de sitio/terminos.html y sitio/privacidad.html: si se edita un texto
// legal sin subir el número, el test falla acá y no en casa de un cliente.
const CONSENT_DOCUMENT_VERSION = '2026-10-27';

// ─────────────────────────────────────────────────────────────────────────────
ipcMain.handle('consent:estado', async () => {
  try {
    const appV = app.getVersion();
    const docV = CONSENT_DOCUMENT_VERSION;
    const aceptado = db.prepare(
      'SELECT app_version, document_version FROM consent_acceptance ORDER BY aceptado_en DESC LIMIT 1'
    ).get();
    return {
      appVersion: appV,
      documentVersion: docV,
      requiere: !aceptado || aceptado.document_version !== docV
    };
  } catch (error) {
    console.error('[consent] Error consultando estado:', error);
    return null; // fail-open: no bloquear la app por un error de infraestructura
  }
});

ipcMain.handle('consent:registrar', async (event, payload) => {
  try {
    const p = payload || {};
    const cfg = readConfigSync() || {};

    // validateSession devuelve { ok, session, user } — el email NO está en la raíz.
    // Leer `sesion.email` sobre el objeto completo daba undefined SIEMPRE, y como
    // `{ ok: false }` es truthy la guarda `!sesion` nunca disparaba: el gate respondsía
    // SESION_INVALIDA aunque la sesión fuera válida y el consentimiento nunca se podía
    // registrar. Misma forma que companies-sync-v1 y users-list-v1.
    let sessionCheck = null;
    try { sessionCheck = validateSession(p.token); } catch (e) { sessionCheck = null; }
    if (!sessionCheck || !sessionCheck.ok || !sessionCheck.user || !sessionCheck.user.email) {
      return { success: false, error: 'SESION_INVALIDA' };
    }
    const usuario = sessionCheck.user;
    if (!p.aceptaTerminos || !p.aceptaDatos || !p.aceptaDatosSensibles) {
      return { success: false, error: 'FALTA_AUTORIZACION' };
    }
    // device_id: identificador aleatorio persistido por instalación
    let deviceId = cfg.consentDeviceId;
    if (!deviceId) {
      deviceId = 'dev-' + require('crypto').randomUUID();
      cfg.consentDeviceId = deviceId;
      try { fs.writeFileSync(configPath, JSON.stringify(cfg, null, 2)); } catch (e) { /* best-effort */ }
    }
    const appV = app.getVersion();
    const docV = CONSENT_DOCUMENT_VERSION;
    const ahora = new Date().toISOString();
    db.prepare(
      `INSERT INTO consent_acceptance
        (device_id, app_version, document_version, usuario, email, nombres,
         acepta_terminos, acepta_datos, acepta_datos_sensibles,
         version_terminos, version_privacidad, texto_hash, ip_local, user_agent,
         aceptado_en, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, 1, 1, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      deviceId, appV, docV, usuario.email, usuario.email, usuario.full_name || '',
      String(p.versionTerminos || ''), String(p.versionPrivacidad || ''),
      String(p.textoHash || ''), '127.0.0.1',
      String((event && event.sender && event.sender.getUserAgent && event.sender.getUserAgent()) || ''),
      ahora, ahora
    );
    return { success: true };
  } catch (error) {
    console.error('[consent] Error registrando aceptación:', error);
    return { success: false, error: 'ERROR_INTERNO' };
  }
});

ipcMain.handle('consent:rechazar', async () => {
  setTimeout(() => { try { app.quit(); } catch (e) { /* noop */ } }, 250);
  return { success: true };
});

// ─────────────────────────────────────────────────────────────────────────────
// 📦882 · Texto legal completo DENTRO del gate (Ley 1581 de 2012, art. 8:
// "la autorización debe ser previa, expresa, informada e inequívoca", y el
// principio de transparencia exige que el titular pueda conocer el tratamiento).
//
// El resumen del gate es un RESUMEN: para que la autorización sea informada, el
// usuario tiene que poder LEER el documento, no creer que existe. Por eso los
// cuatro textos van dentro de la app y no solo como link a la web.
//
// 🔴 POR QUÉ UNA COPIA Y NO LEER `sitio/` DIRECTO.
// `sitio/` vive FUERA de `sgsst-electron-app/`, y electron-builder solo empaqueta
// esta carpeta (`build.files` es relativo al app dir, y ahí solo entran sus
// archivos). Leyendo de `sitio/` la app instalada no tendría el archivo y el gate
// se quedaría sin texto.
// La copia de `legal/` es BYTE A BYTE de `sitio/`, y eso lo verifica un test
// (`main/test-consent-lectura-882.js`) comparando los SHA-256 de los dos lados: si
// el texto legal cambia en el sitio y nadie copia, el test se cae. La fuente única
// sigue siendo `sitio/`; `legal/` es un espejo verificado, no una segunda redacción.
//
// 🔴 POR QUÉ UNA LISTA BLANCA Y NO UN PATH.
// El renderer no puede mandar una ruta: solo uno de estos cuatro nombres, y el
// archivo se resuelve con path.join sobre una carpeta fija. Así no hay forma de
// leer `config.json`, `google-tokens.enc` ni nada fuera de `legal/`, aunque el
// renderer esté comprometido. Lectura pura: nunca escribe.
//
// Devuelve el HTML CRUDO del archivo; el recorte a `<main>` lo hace el renderer con
// DOMParser (no hay que mandar el `<head>` ni el CSS del sitio, que no viaja).
// Ante cualquier error devuelve success:false con un código, y el renderer lo
// trata como fail-open: el gate sigue funcionando con el resumen y los links.
// ─────────────────────────────────────────────────────────────────────────────
const LEGAL_DOCUMENTOS_PERMITIDOS = Object.freeze({
  'privacidad': 'privacidad.html',
  'terminos': 'terminos.html',
  'anexo-encargo': 'anexo-encargo.html',
  'autorizacion-trabajadores': 'autorizacion-trabajadores.html'
});

ipcMain.handle('consent:documento', async (event, nombre) => {
  try {
    const archivo = LEGAL_DOCUMENTOS_PERMITIDOS[String(nombre || '').trim()];
    if (!archivo) {
      return { success: false, error: 'DOCUMENTO_NO_PERMITIDO' };
    }
    const dirLegal = path.join(__dirname, 'legal');
    const ruta = path.join(dirLegal, archivo);
    // Defensa en profundidad: aunque `archivo` viene de la lista blanca, se
    // verifica igual que la ruta resuelta siga dentro de la carpeta. Si alguien
    // metiera un "../" en la lista, esto lo detiene igual.
    const relativo = path.relative(dirLegal, ruta);
    if (relativo.startsWith('..') || path.isAbsolute(relativo)) {
      console.error('[legal] Ruta fuera de la carpeta legal:', ruta);
      return { success: false, error: 'RUTA_INVALIDA' };
    }
    const html = fs.readFileSync(ruta, 'utf8');
    return { success: true, nombre: String(nombre).trim(), html };
  } catch (error) {
    console.error('[legal] Error leyendo el documento legal:', error);
    return { success: false, error: 'LECTURA_FALLIDA' };
  }
});

// Manejar la verificación manual de actualizaciones desde configuraciones
ipcMain.handle('check-for-updates-manual', async () => {
  try {
    sendLog('[UPDATER] Solicitud manual de verificación de actualizaciones desde Configuraciones', 'INFO');
    checkForUpdatesSafe();
    return { success: true };
  } catch (error) {
    sendLog(`[UPDATER] Error en verificación manual: ${error.message}`, 'ERROR');
    return { success: false, error: { code: 'UPDATE_CHECK_FAILED', message: error.message } };
  }
});

// 📦546 — Descarga manual como FALLBACK. El flujo principal es auto-descarga
// (autoDownload=true en main.js). Este IPC queda por si la auto-descarga falla
// y el usuario quiere reintentar desde el panel del header.
ipcMain.handle('update:download', async () => {
  try {
    sendLog('[UPDATER] Usuario solicitó descarga manual de la actualización', 'INFO');
    if (typeof autoUpdater.downloadUpdate === 'function') {
      autoUpdater.downloadUpdate();
      return { success: true };
    }
    return { success: false, error: { code: 'NOT_AVAILABLE', message: 'autoUpdater no disponible' } };
  } catch (error) {
    sendLog(`[UPDATER] Error iniciando descarga: ${error.message}`, 'ERROR');
    return { success: false, error: { code: 'DOWNLOAD_FAILED', message: error.message } };
  }
});

// 📦581 (Loop 9) — Release notes desde GitHub API.
// Cache por 1 hora para no martillar la API. Devuelve la última release.
// El renderer puede mostrar el body markdown (sin procesar) en el modal.
const releaseNotesCache = { data: null, fetchedAt: 0 };
const RELEASE_NOTES_TTL = 60 * 60 * 1000; // 1 hora
const GITHUB_REPO = 'Reivaj640/SG-SST-E';

ipcMain.handle('get-release-notes', async () => {
  try {
    // Devolver cache si está fresco
    if (releaseNotesCache.data && (Date.now() - releaseNotesCache.fetchedAt) < RELEASE_NOTES_TTL) {
      return { success: true, cached: true, data: releaseNotesCache.data };
    }
    // Fetch desde GitHub
    const url = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
    const response = await fetch(url, {
      headers: { 'Accept': 'application/vnd.github+json', 'User-Agent': 'K+AIR-Updater' }
    });
    if (!response.ok) {
      return { success: false, error: { code: 'HTTP_' + response.status, message: `GitHub respondió ${response.status}` } };
    }
    const data = await response.json();
    // Extraer lo que nos sirve
    const release = {
      tagName: data.tag_name || '',
      name: data.name || data.tag_name || '',
      body: data.body || '',  // markdown
      publishedAt: data.published_at || '',
      htmlUrl: data.html_url || ''
    };
    releaseNotesCache.data = release;
    releaseNotesCache.fetchedAt = Date.now();
    sendLog(`[UPDATER] Release notes fetched: ${release.tagName}`, 'INFO');
    return { success: true, cached: false, data: release };
  } catch (error) {
    sendLog(`[UPDATER] Error fetching release notes: ${error.message}`, 'ERROR');
    return { success: false, error: { code: 'FETCH_FAILED', message: error.message } };
  }
});

// Manejar la obtención de la ruta de la aplicación
ipcMain.handle('get-app-path', async () => {
  try {
    console.log('Handling get-app-path request');
    return app.getAppPath();
  } catch (error) {
    console.error('Error getting app path:', error);
    return __dirname; // Valor por defecto en caso de error
  }
});

// Crear acceso directo en el escritorio del usuario (Windows)
// Nota: autoUpdater.quitAndInstall() NO recrea shortcuts, por eso este IPC existe
// 📦465 (2026-07-03) — Refactor: lógica extraída a _ensureDesktopShortcut()
// para poder invocarla desde la auto-reparación silenciosa en app.whenReady()
// (fix para "instalación limpia o actualización no crea shortcut en escritorio").
function _ensureDesktopShortcut() {
  try {
    if (process.platform !== 'win32') {
      return { success: false, error: 'Solo disponible en Windows' };
    }

    const desktopPath = app.getPath('desktop');
    const shortcutPath = path.join(desktopPath, 'K+AIR.lnk');

    // En producción: apunta al .exe instalado (C:\Program Files\K+AIR\K+AIR.exe)
    // En desarrollo: apunta a electron.exe + ruta del proyecto
    const target = process.execPath;
    const args = app.isPackaged ? '' : `"${app.getAppPath()}"`;
    const cwd = app.isPackaged ? path.dirname(target) : __dirname;

    // Buscar icono multi-res: prod junto al .exe, dev en assets/
    // Prioriza el multi-res porque se ve nítido a cualquier tamaño (16-256px)
    let iconPath;
    if (app.isPackaged) {
      const candidates = [
        path.join(path.dirname(process.execPath), 'resources', 'assets', 'K+AIR-multires.ico'),
        path.join(path.dirname(process.execPath), 'assets', 'K+AIR-multires.ico'),
        path.join(path.dirname(process.execPath), 'K+AIR-multires.ico'),
        path.join(path.dirname(process.execPath), 'resources', 'assets', 'KIAR256.ico'),
        path.join(path.dirname(process.execPath), 'assets', 'KIAR256.ico'),
        path.join(path.dirname(process.execPath), 'KIAR256.ico'),
        path.join(path.dirname(process.execPath), 'K+AIR.ico')
      ];
      iconPath = candidates.find(p => fs.existsSync(p)) || candidates[0];
    } else {
      const devCandidates = [
        path.join(__dirname, 'assets', 'K+AIR-multires.ico'),
        path.join(__dirname, 'assets', 'KIAR256.ico')
      ];
      iconPath = devCandidates.find(p => fs.existsSync(p)) || devCandidates[0];
    }

    // 'replace' sobreescribe si ya existe
    shell.writeShortcutLink(shortcutPath, 'replace', {
      target,
      args,
      cwd,
      icon: iconPath,
      iconIndex: 0,
      description: 'K+AIR - Sistema de Gestión de Seguridad y Salud en el Trabajo',
      appUserModelId: 'com.jrfsoluciones.sgsst'
    });

    sendLog(`[SHORTCUT] Acceso directo creado/actualizado: ${shortcutPath}`, 'INFO');
    return { success: true, path: shortcutPath };
  } catch (error) {
    sendLog(`[SHORTCUT] Error creando acceso directo: ${error.message}`, 'ERROR');
    return { success: false, error: error.message };
  }
}

ipcMain.handle('create-desktop-shortcut', async () => {
  return _ensureDesktopShortcut();
});

// Verificar si ya existe el acceso directo en el escritorio
ipcMain.handle('check-desktop-shortcut', async () => {
  try {
    if (process.platform !== 'win32') {
      return { exists: false, path: null };
    }
    const shortcutPath = path.join(app.getPath('desktop'), 'K+AIR.lnk');
    const exists = fs.existsSync(shortcutPath);
    return { exists, path: exists ? shortcutPath : null };
  } catch (error) {
    return { exists: false, path: null, error: error.message };
  }
});

// ===============================
// 🔍 VERIFICACIÓN DE DEPENDENCIAS
// ===============================

/**
 * Verifica el estado de las dependencias externas (Python, scripts, etc.)
 * @returns {object} - Estado de las dependencias
 */
ipcMain.handle('check-dependencies', async () => {
  const result = {
    python: { available: false, path: null, version: null, error: null },
    scripts: { available: false, missing: [], error: null },
    overall: false,
    messages: []
  };

  // 1. Verificar Python
  try {
    const pythonPath = await getPython();
    result.python.available = true;
    result.python.path = pythonPath;

    // Obtener versión de Python
    try {
      const { stdout } = await execFilePromise(pythonPath, ['--version']);
      result.python.version = stdout.trim();
    } catch (vError) {
      result.python.version = 'Desconocida';
    }

    // 📦986 — Que el Python exista y responda NO basta: los scripts de Portear
    // necesitan pandas y openpyxl. Sin este chequeo, una maquina con un Python
    // sin dependencias arrancaba "bien" y fallaba a mitad de uso, con un
    // ModuleNotFoundError sin ninguna pista de la causa.
    const conDeps = await pythonTieneDependencias(pythonPath);
    result.python.hasDependencies = conDeps;
    if (!conDeps) {
      result.python.error = 'El Python encontrado no tiene ' + PYTHON_DEPS_REQUERIDAS.join(' ni ') + '.';
      result.messages.push({
        type: 'error',
        title: 'Al Python le faltan dependencias',
        message: `El Python en "${pythonPath}" se ejecuta, pero no tiene ${PYTHON_DEPS_REQUERIDAS.join(' ni ')}. `
          + 'Sin ellas no funcionan el registro de ausentismo, las actas ni los indicadores. '
          + 'Si tiene el repositorio: ejecute scripts\\prepare-python-embed.bat. '
          + 'Si usa la app instalada: reinstale K+AIR desde un instalador que incluya el Python embebido.'
      });
    }
  } catch (pyError) {
    result.python.error = pyError.message;
    result.messages.push({
      type: 'error',
      title: 'Python no está instalado',
      message: 'Python 3.10-3.12 no fue encontrado. Instálelo desde python.org y agréguelo al PATH.'
    });
  }

  // 2. Verificar scripts críticos de Python
  const criticalScripts = [
    'map_directory.py',
    'actualizar_ausentismo.py',
    'convert_docx_to_pdf.py',
    'convert_xlsx_to_pdf.py',
    'copasst_acta_generator.py',
    'comite_convivencia_acta_generator.py',
    'dashboard_scanner.py'
  ];

  const missingScripts = [];
  for (const script of criticalScripts) {
    const scriptPath = getPythonScriptPath(script);
    if (!fs.existsSync(scriptPath)) {
      missingScripts.push(script);
    }
  }

  if (missingScripts.length === 0) {
    result.scripts.available = true;
  } else {
    result.scripts.missing = missingScripts;
    result.scripts.error = `Scripts faltantes: ${missingScripts.join(', ')}`;
    result.messages.push({
      type: 'error',
      title: 'Scripts de Python faltantes',
      message: `Los siguientes scripts no se encontraron: ${missingScripts.join(', ')}. Esto puede indicar un problema con la instalación.`
    });
  }

  // 3. Determinar estado general
  // 📦986 — El Python sin dependencias NO cuenta como disponible: el error de
  // arranque tiene que salir aqui, no cuando el usuario intente registrar.
  result.overall = result.python.available && result.scripts.available
    && result.python.hasDependencies !== false;

  if (result.overall) {
    result.messages.push({
      type: 'success',
      title: 'Todas las dependencias están disponibles',
      message: 'Python y los scripts requeridos están correctamente instalados.'
    });
  }

  return result;
});

// ===============================
// 🎨 SISTEMA DE TEMAS (Claro/Oscuro/Sistema)
// ===============================

// Obtener el tema actual del sistema operativo
ipcMain.handle('get-system-theme', async () => {
  try {
    const isDark = nativeTheme.shouldUseDarkColors;
    return { success: true, theme: isDark ? 'dark' : 'light' };
  } catch (error) {
    console.error('Error getting system theme:', error);
    return { success: false, error: error.message, theme: 'light' };
  }
});

// Guardar preferencia de tema del usuario
ipcMain.handle('save-theme-preference', async (event, themeMode) => {
  try {
    const config = await (async () => {
      try {
        const data = await fsp.readFile(configPath, 'utf8');
        return JSON.parse(data);
      } catch {
        return {};
      }
    })();
    
    if (!config.uiSettings) config.uiSettings = {};
    config.uiSettings.theme = themeMode;
    
    await fsp.writeFile(configPath, JSON.stringify(config, null, 2));
    console.log(`[MAIN] Tema guardado: ${themeMode}`);
    
    return { success: true, theme: themeMode };
  } catch (error) {
    console.error('Error saving theme preference:', error);
    return { success: false, error: error.message };
  }
});

// Obtener preferencia de tema guardada
ipcMain.handle('get-theme-preference', async () => {
  try {
    const data = await fsp.readFile(configPath, 'utf8');
    const config = JSON.parse(data);
    const savedTheme = config.uiSettings?.theme || 'system';
    return { success: true, theme: savedTheme };
  } catch (error) {
    return { success: true, theme: 'system' };
  }
});

// Aplicar tema efectivo (resuelve 'system' a 'light' o 'dark')
ipcMain.handle('get-effective-theme', async () => {
  try {
    const data = await fsp.readFile(configPath, 'utf8').catch(() => '{}');
    const config = JSON.parse(data);
    const savedTheme = config.uiSettings?.theme || 'system';
    
    if (savedTheme === 'system') {
      const systemTheme = nativeTheme.shouldUseDarkColors ? 'dark' : 'light';
      return { success: true, theme: systemTheme, source: 'system' };
    }
    
    return { success: true, theme: savedTheme, source: 'user' };
  } catch (error) {
    return { success: true, theme: 'light', source: 'default' };
  }
});

// Notificar a todas las ventanas cuando cambia el tema del sistema
nativeTheme.on('updated', () => {
  const systemTheme = nativeTheme.shouldUseDarkColors ? 'dark' : 'light';
  console.log(`[MAIN] Tema del sistema cambiado a: ${systemTheme}`);

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('system-theme-changed', systemTheme);
  }
});

// ===============================
// 📊 DASHBOARD ALERTAS - CÁLCULO DESDE DATOS INTERNOS
// ===============================

/**
 * 📦1258 · La ultima consulta del 3.2.1 (los accidentes sin radicar que
 * reporto la ARL) de una empresa. Vive en `furat-sin-radicados.json`, al
 * lado del config.json. Si no hay consulta devuelve null: NO se inventa un 0.
 */
function leerUltimaConsultaFurat(companyName) {
  try {
    const archivo = path.join(path.dirname(configPath), 'furat-sin-radicados.json');
    if (!fs.existsSync(archivo)) return null;
    const crudo = JSON.parse(fs.readFileSync(archivo, 'utf8'));
    const empresas = (crudo && crudo.empresas) || {};
    const clave = String(companyName || '').trim();
    if (empresas[clave] && empresas[clave].datos) return empresas[clave];
    const keys = Object.keys(empresas);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (String(k).trim().toLowerCase() === clave.toLowerCase() && empresas[k] && empresas[k].datos) {
        return empresas[k];
      }
    }
    return null;
  } catch (e) { return null; }
}

/**
 * Calcula las alertas del dashboard usando las funciones existentes de Recursos
 * en lugar de depender de archivos Excel externos.
 */
async function getDashboardAlertas(rootPath, companyName) {
  const today = new Date();
  const currentMonth = today.getMonth();
  const currentYear = today.getFullYear();

  // Estructura base de retorno (misma que dashboard_scanner.py)
  const dashboard_data = {
    kpis: {
      accidents_month: 0,
      accidents_year: 0,
      pric_active: 0,
      overdue_docs: 0,
      compliance: 0,
      recursos_alerts: 0,
      gestion_salud_alerts: 0,
      // 📦829 · Gestión Integral tambien cuenta sus pendientes, para que la
      // tarjeta del modulo no quede fija en "ok" como estaba antes.
      gestion_integral_alerts: 0
    },
    tasks: [],
    module_status: {
      recursos: "ok",
      "gestion-integral": "ok",
      "gestion-salud": "ok",
      peligros: "ok",
      amenazas: "ok",
      verificacion: "ok",
      mejoramiento: "ok"
    },
    recursos_detail: {
      capacitaciones_vencidas: {
        total: 0,
        copasst: 0,
        comite_convivencia: 0,
        inducciones: 0,
        curso_50_horas: 0,
        otros: 0
      },
      capacitaciones_proximas: {
        total: 0,
        en_7_dias: 0,
        en_15_dias: 0
      },
      epp_por_entregar: 0,
      cumplimiento_porcentaje: 0
    },
    overall_status: "ok"
  };

  try {
    // ========================================================================
    // 1. CAPACITACIONES - Usar calculateCapacitacionesStats
    // ========================================================================
    const capacitacionesStats = await calculateCapacitacionesStats(rootPath);
    
    // Calcular vencidas y próximas desde las capacitaciones programadas
    const capacitaciones = await obtenerCapacitacionesDetalladas(rootPath);

    const vencidas = capacitaciones.filter(c => c.vencida && !c.realizada);
    const proximas_7 = capacitaciones.filter(c => c.proxima_7 && !c.realizada);
    const proximas_15 = capacitaciones.filter(c => c.proxima_15 && !c.realizada);
    // Solo contar como pendientes las que tienen fecha asignada y no están realizadas
    // Esto alinea el badge del dashboard con el widget de capacitaciones
    const pendientes_totales = capacitaciones.filter(c => c.fecha && !c.realizada);
    const sin_fecha = capacitaciones.filter(c => !c.fecha && !c.realizada);

    // Clasificar vencidas por tipo
    const vencidas_por_tipo = {
      copasst: 0,
      comite_convivencia: 0,
      inducciones: 0,
      curso_50_horas: 0,
      otros: 0
    };
    
    vencidas.forEach(c => {
      const tema = (c.tema || '').toLowerCase();
      if (tema.includes('copasst') || tema.includes('copas')) {
        vencidas_por_tipo.copasst++;
      } else if (tema.includes('comite') || tema.includes('convivencia')) {
        vencidas_por_tipo.comite_convivencia++;
      } else if (tema.includes('induccion') || tema.includes('reinduccion')) {
        vencidas_por_tipo.inducciones++;
      } else if (tema.includes('50 horas') || tema.includes('curso 50')) {
        vencidas_por_tipo.curso_50_horas++;
      } else {
        vencidas_por_tipo.otros++;
      }
    });
    
    // Actualizar KPIs
    dashboard_data.kpis.overdue_docs = vencidas.length;
    // 📦1118 · Las vencidas por mes de vencimiento: es la serie que dibuja la
    // curva de la card "Documentos vencidos".
    const vencidasPorMes = new Array(12).fill(0);
    vencidas.forEach(c => {
        if (!c.fecha) return;
        const m = c.fecha.getMonth();
        if (m >= 0 && m < 12) vencidasPorMes[m]++;
    });
    dashboard_data.kpis.overdue_docs_monthly = vencidasPorMes;
    
    // ========================================================================
    // 1b. PLAN DE TRABAJO - Calcular cumplimiento
    // ========================================================================
    const planTrabajoStats = await calculatePlanTrabajoStats(rootPath, currentYear);
    dashboard_data.kpis.compliance = planTrabajoStats.porcentajeAvance;
    // 📦1118 · La serie mensual del plan para la curva de la card.
    dashboard_data.kpis.plan_monthly = planTrabajoStats.avancePorMes;
    sendLog(`[DASHBOARD] 📊 Plan de Trabajo: ${planTrabajoStats.porcentajeAvanceCeldas}% (${planTrabajoStats.celdasEjecutadas}/${planTrabajoStats.celdasProgramadas} celdas)`, 'INFO');

    // REGLA DE ORO ACTUALIZADA: Alertas de recursos = Vencidas + Pendientes de gestión
    // Esto asegura que el badge del home coincida con lo que el usuario ve dentro del módulo.
    
    // KPI ESPECÍFICO: Solo capacitaciones (para alinear con widget)
    dashboard_data.kpis.capacitaciones_alertas = pendientes_totales.length;
    
    // KPI GENERAL: Todo el módulo Recursos (capacitaciones + presupuesto + comités)
    dashboard_data.kpis.recursos_alerts = pendientes_totales.length;

    // LOG DE AUDITORÍA: Desglose de alertas para debugging
    const futuras = pendientes_totales.length - vencidas.length - proximas_7.length;
    sendLog(`[DASHBOARD] 📊 Capacitaciones: ${pendientes_totales.length} alertas (${vencidas.length} vencidas, ${proximas_7.length} en 7 días, ${futuras > 0 ? futuras : 0} futuras, ${sin_fecha.length} sin fecha)`, 'INFO');

    // LOG DETALLADO: Listar las capacitaciones pendientes con fecha
    if (pendientes_totales.length > 0) {
      sendLog(`[DASHBOARD] 📋 Detalle de ${pendientes_totales.length} capacitaciones pendientes:`, 'INFO');
      pendientes_totales.forEach((c, i) => {
        const estado = c.vencida ? 'VENCIDA' : c.proxima_7 ? 'PRÓXIMA (7 días)' : c.proxima_15 ? 'PRÓXIMA (15 días)' : 'FUTURA';
        const fechaStr = c.fecha ? c.fecha.toISOString().split('T')[0] : 'SIN FECHA';
        sendLog(`  [${i+1}] "${c.tema}" - Fecha: ${fechaStr} - Estado: ${estado}`, 'INFO');
      });
    }

    dashboard_data.recursos_detail.capacitaciones_vencidas = {
      total: vencidas.length,
      copasst: vencidas_por_tipo.copasst,
      comite_convivencia: vencidas_por_tipo.comite_convivencia,
      inducciones: vencidas_por_tipo.inducciones,
      curso_50_horas: vencidas_por_tipo.curso_50_horas,
      otros: vencidas_por_tipo.otros
    };
    
    dashboard_data.recursos_detail.capacitaciones_proximas = {
      total: proximas_7.length + proximas_15.length,
      en_7_dias: proximas_7.length,
      en_15_dias: proximas_15.length
    };
    
    dashboard_data.recursos_detail.cumplimiento_porcentaje = capacitacionesStats.porcentajeCumplimiento;

    // TAREA CRÍTICA: Capacitaciones vencidas
    if (vencidas.length > 0) {
      const detalles = [];
      if (vencidas_por_tipo.copasst > 0) detalles.push(`${vencidas_por_tipo.copasst} COPASST`);
      if (vencidas_por_tipo.comite_convivencia > 0) detalles.push(`${vencidas_por_tipo.comite_convivencia} Comité Convivencia`);
      if (vencidas_por_tipo.inducciones > 0) detalles.push(`${vencidas_por_tipo.inducciones} Inducciones`);
      if (vencidas_por_tipo.curso_50_horas > 0) detalles.push(`${vencidas_por_tipo.curso_50_horas} Curso 50 Horas`);
      if (vencidas_por_tipo.otros > 0) detalles.push(`${vencidas_por_tipo.otros} Otras`);

      const mensaje_detalles = detalles.length > 0 ? ` (${detalles.join(', ')})` : '';

      // Obtener nombres de las capacitaciones vencidas para mostrar en la descripción
      const nombresVencidas = vencidas.slice(0, 3).map(v => v.tema).join('; ');
      const faltantes = vencidas.length > 3 ? ` (+${vencidas.length - 3} más)` : '';

      dashboard_data.tasks.push({
        title: `${vencidas.length} Capacitaciones Vencidas${mensaje_detalles}`,
        desc: `${nombresVencidas}${faltantes}. Cumplimiento actual: ${capacitacionesStats.porcentajeCumplimiento}%`,
        priority: capacitacionesStats.porcentajeCumplimiento < 50 ? "critical" : "warning",
        module: "capacitaciones",
        icon: "fas fa-chalkboard-teacher",
        submodule: "1.2.1 Programa de Capacitación"
      });

      // LOG DE DEPURACIÓN: Alerta de capacitaciones vencidas
      console.log(`[DASHBOARD] 📋 [CAPACITACIONES] Alerta agregada (VENCIDAS):`, {
        titulo: `${vencidas.length} Capacitaciones Vencidas${mensaje_detalles}`,
        descripcion: `${nombresVencidas}${faltantes}. Cumplimiento: ${capacitacionesStats.porcentajeCumplimiento}%`,
        vencidas: vencidas.length,
        detalles: detalles,
        cumplimiento: capacitacionesStats.porcentajeCumplimiento
      });

      dashboard_data.module_status.recursos = capacitacionesStats.porcentajeCumplimiento < 50 ? "danger" : "warning";
    }
    // TAREA DE GESTIÓN: Capacitaciones pendientes (aunque no estén vencidas)
    else if (pendientes_totales.length > 0) {
      const proximas_texto = proximas_7.length > 0 ? ` (${proximas_7.length} esta semana)` : '';

      dashboard_data.tasks.push({
        title: `${pendientes_totales.length} Capacitaciones Pendientes${proximas_texto}`,
        desc: `Cronograma anual en curso. Próxima ejecución: ${pendientes_totales[0].fecha || 'Sin fecha'}.`,
        priority: "info",
        module: "capacitaciones",
        icon: "fas fa-calendar-check",
        submodule: "1.2.1 Programa de Capacitación"
      });

      // LOG DE DEPURACIÓN: Alerta de capacitaciones pendientes
      console.log(`[DASHBOARD] 📋 [CAPACITACIONES] Alerta agregada (PENDIENTES):`, {
        titulo: `${pendientes_totales.length} Capacitaciones Pendientes${proximas_texto}`,
        descripcion: `Cronograma anual en curso. Próxima: ${pendientes_totales[0].fecha || 'Sin fecha'}`,
        pendientes: pendientes_totales.length,
        proximas_7: proximas_7.length
      });
    } else {
      // LOG DE DEPURACIÓN: Sin alertas de capacitaciones
      console.log(`[DASHBOARD] ✅ [CAPACITACIONES] Sin alertas - ${vencidas.length} vencidas, ${pendientes_totales.length} pendientes`);
    }

    // ========================================================================
    // 2. INDUCCIONES - Usar calculateInduccionesStats
    // ========================================================================
    const induccionesStats = await calculateInduccionesStats(rootPath, companyName);

    // Si hay inducciones pendientes, agregar alerta
    if (induccionesStats.pendientes > 0) {
      const cumplimiento = induccionesStats.porcentajeCompletado;

      dashboard_data.tasks.push({
        title: `${induccionesStats.pendientes} Inducciones Pendientes`,
        desc: `Trabajadores sin inducción SST. Cumplimiento: ${cumplimiento}%`,
        priority: cumplimiento < 50 ? "critical" : (cumplimiento < 90 ? "warning" : "info"),
        module: "inducciones",
        icon: "fas fa-user-check",
        submodule: "1.2.2 Inducción y Reinducción"
      });

      // LOG DE DEPURACIÓN: Alerta de inducciones
      console.log(`[DASHBOARD] 📋 [INDUCCIONES] Alerta agregada:`, {
        titulo: `${induccionesStats.pendientes} Inducciones Pendientes`,
        descripcion: `Trabajadores sin inducción. Cumplimiento: ${cumplimiento}%`,
        pendientes: induccionesStats.pendientes,
        totalTrabajadores: induccionesStats.totalTrabajadores,
        completadas: induccionesStats.completadas,
        cumplimiento: cumplimiento
      });

      // Sumar al contador de alertas de gestion-salud
      if (cumplimiento < 90) {
        dashboard_data.kpis.gestion_salud_alerts = (dashboard_data.kpis.gestion_salud_alerts || 0) + induccionesStats.pendientes;
      }

      // Actualizar estado de gestion-salud (NO recursos)
      if (cumplimiento < 50) {
        dashboard_data.module_status["gestion-salud"] = "danger";
      } else if (dashboard_data.module_status["gestion-salud"] !== "danger") {
        dashboard_data.module_status["gestion-salud"] = "warning";
      }
    } else {
      // LOG DE DEPURACIÓN: Sin alertas de inducciones
      console.log(`[DASHBOARD] ✅ [INDUCCIONES] Sin alertas - ${induccionesStats.pendientes} pendientes`);
    }

    // ========================================================================
    // 2.5 ACCIDENTES AÑO ACTUAL (Registro Estadístico 3.2.3)
    // ========================================================================
    // 📦1258 · La card de accidentes del panel sale de la ULTIMA CONSULTA del
    // 3.2.1 (los accidentes sin radicar de la ARL), no del Excel del 3.2.3.
    const consultaArl = leerUltimaConsultaFurat(companyName);
    try {
      const gestionSaludDir = path.join(rootPath, '3. Gestión de la Salud');
      if (!fs.existsSync(gestionSaludDir)) {
        sendLog(`[DASHBOARD] ℹ️ Carpeta "3. Gestión de la Salud" no encontrada`, 'INFO');
      } else {
        const subDirs = fs.readdirSync(gestionSaludDir);
        const registroDir = subDirs.find(d => d.startsWith('3.2.3'));
        
        if (!registroDir) {
          sendLog(`[DASHBOARD] ℹ️ Subcarpeta 3.2.3 no encontrada en Gestión de la Salud`, 'INFO');
        } else {
          const registroPath = path.join(gestionSaludDir, registroDir);
          const files = fs.readdirSync(registroPath);
          const excelFile = files.find(f => f.toLowerCase().endsWith('.xlsx') && !f.startsWith('~$'));
          
          if (!excelFile) {
            sendLog(`[DASHBOARD] ℹ️ No se encontró archivo Excel en ${registroDir}`, 'INFO');
          } else {
            const excelPath = path.join(registroPath, excelFile);
            const workbook = xlsx.readFile(excelPath);
            const sheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[sheetName];
            const rawData = xlsx.utils.sheet_to_json(worksheet, { header: 1, defval: '' });

            // Buscar fila de headers (como get-accidentes-stats)
            let headerRowIdx = -1;
            for (let i = 0; i < Math.min(10, rawData.length); i++) {
              const row = rawData[i];
              if (row && row.some(c => {
                const s = String(c).trim().toLowerCase();
                return s === 'ciudad' || s === 'año' || s === 'evento';
              })) {
                headerRowIdx = i;
                break;
              }
            }
            if (headerRowIdx === -1) headerRowIdx = 0;

            const headers = rawData[headerRowIdx].map(h => 
              String(h).trim().replace(/\r\n|\r|\n/g, '')
            );
            const idx = (name) => headers.findIndex(h => h.toLowerCase() === name.toLowerCase());

            const iAnio = idx('Año');
            const iFecha = idx('Fecha del incidente');
            const iEvento = idx('Evento');

            sendLog(`[DASHBOARD] 📋 Accidentes headers: Año=${iAnio}, Fecha=${iFecha}, Evento=${iEvento} (archivo: ${excelFile})`, 'INFO');

            // 📦1118 · La serie mensual: la curva de la card "Accidentes" la dibuja.
            const monthlyCount = new Array(12).fill(0);
            let count = 0;
            for (let r = headerRowIdx + 1; r < rawData.length; r++) {
              const row = rawData[r];
              if (!row || row.length === 0) continue;

              // Filtrar por año
              if (iAnio >= 0) {
                const anio = parseInt(row[iAnio]);
                if (!anio || anio !== today.getFullYear()) continue;
              }

              // Filtrar por evento AT
              if (iEvento >= 0) {
                const evento = String(row[iEvento] || '').trim().toLowerCase();
                if (evento !== 'at') continue;
              }

              // 📦1118 · El mes del accidente (misma conversion de fecha que el
              // modulo de frecuencia: numero serial de Excel, Date o texto).
              let mesIdx = -1;
              const fechaVal = row[iFecha];
              if (fechaVal) {
                  let fecha = null;
                  if (typeof fechaVal === 'number' && fechaVal >= 1) {
                      const utc = new Date((fechaVal - 25569) * 86400 * 1000);
                      fecha = new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate());
                  } else if (fechaVal instanceof Date) {
                      fecha = fechaVal;
                  } else {
                      const parsed = new Date(fechaVal);
                      if (!isNaN(parsed.getTime())) fecha = parsed;
                  }
                  if (fecha && !isNaN(fecha.getTime())) mesIdx = fecha.getMonth();
              }
              if (mesIdx >= 0 && mesIdx < 12) monthlyCount[mesIdx]++;
              count++;
            }

            // 📦1258 · Si hay consulta del 3.2.1, el Excel no manda: el dato sale
            // de la ARL (se aplica abajo).
            if (!consultaArl) {
              dashboard_data.kpis.accidents_year = count;
              dashboard_data.kpis.accidents_monthly = monthlyCount;
              // El KPI de "accidentes del mes" nunca se llenaba: sale de la serie.
              dashboard_data.kpis.accidents_month = monthlyCount[currentMonth] || 0;
              sendLog(`[DASHBOARD] 📊 Accidentes año ${today.getFullYear()}: ${count} (fuente: ${excelFile})`, 'INFO');
            }
          }
        }
      }
    } catch (error) {
      sendLog(`[DASHBOARD] ⚠️ Error leyendo datos de accidentes: ${error.message}`, 'WARN');
    }

    // ========================================================================
    // 2.6 ACCIDENTES SIN RADICAR (3.2.1) — 📦1258 · la card del panel
    // ========================================================================
    if (consultaArl) {
      const items = Array.isArray(consultaArl.datos.items) ? consultaArl.datos.items : [];
      const mensual = new Array(12).fill(0);
      let delAnio = 0;
      items.forEach(function (it) {
        const m = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/.exec(String((it && it.fechaOcurrencia) || '').trim());
        if (!m) return;
        const anio = Number(m[3]);
        const mes = Number(m[2]) - 1;
        if (anio !== currentYear || !(mes >= 0 && mes < 12)) return;
        delAnio++;
        mensual[mes]++;
      });
      dashboard_data.kpis.accidents_year = delAnio;
      dashboard_data.kpis.accidents_monthly = mensual;
      dashboard_data.kpis.accidents_month = mensual[currentMonth] || 0;
      dashboard_data.kpis.accidents_fuente = 'arl-3.2.1';
      dashboard_data.kpis.accidents_consulta = consultaArl.fecha || '';
      sendLog(`[DASHBOARD] 📊 Accidentes sin radicar (ARL, 3.2.1) del año ${currentYear}: ${delAnio}`, 'INFO');
    } else {
      // Sin consulta: la card lo dice. No se inventa un 0.
      dashboard_data.kpis.accidents_year = null;
      dashboard_data.kpis.accidents_monthly = null;
      dashboard_data.kpis.accidents_month = null;
      dashboard_data.kpis.accidents_fuente = 'sin-consulta';
      dashboard_data.kpis.accidents_consulta = '';
    }

    // ========================================================================
    // 3. EPP - Usar calculateEppsStats
    // ========================================================================
    const eppsStats = await calculateEppsStats(rootPath);

    // Si hay EPP pendientes, agregar alerta
    if (eppsStats.pendientes > 0) {
      dashboard_data.tasks.push({
        title: `${eppsStats.pendientes} EPP Por Entregar`,
        desc: "Equipos de protección programados sin registro de entrega.",
        priority: "critical",
        module: "epp",
        icon: "fas fa-vest",
        submodule: "2.13.1 Elementos de Protección Personal"
      });

      // LOG DE DEPURACIÓN: Alerta de EPP
      console.log(`[DASHBOARD] 📋 [EPP] Alerta agregada:`, {
        titulo: `${eppsStats.pendientes} EPP Por Entregar`,
        descripcion: "Equipos de protección programados sin registro de entrega.",
        pendientes: eppsStats.pendientes,
        totalEPPs: eppsStats.totalEPPs,
        entregados: eppsStats.entregados
      });

      dashboard_data.kpis.recursos_alerts += eppsStats.pendientes;
      dashboard_data.recursos_detail.epp_por_entregar = eppsStats.pendientes;
      dashboard_data.module_status.recursos = "danger";
    } else {
      // LOG DE DEPURACIÓN: Sin alertas de EPP
      console.log(`[DASHBOARD] ✅ [EPP] Sin alertas - ${eppsStats.pendientes} pendientes`);
    }

    // ========================================================================
    // 4. PRESUPUESTO - Usar calculatePresupuestoStats
    // ========================================================================
    const presupuestoStats = await calculatePresupuestoStats(rootPath, companyName);

    // Si hay alertas de presupuesto, agregar tarea
    if (presupuestoStats.alertas.length > 0 || presupuestoStats.estado !== 'ok') {
      let titulo = `Presupuesto: ${presupuestoStats.porcentajeEjecucion}% ejecutado`;
      let descripcion = `Total asignado: $${(presupuestoStats.totalAsignado / 1000000).toFixed(1)}M | Ejecutado: $${(presupuestoStats.totalEjecutado / 1000000).toFixed(1)}M | Saldo: $${(presupuestoStats.saldoDisponible / 1000000).toFixed(1)}M`;

      if (presupuestoStats.alertas.length > 0) {
        descripcion += ` | Alertas: ${presupuestoStats.alertas.join(', ')}`;
      }

      dashboard_data.tasks.push({
        title: titulo,
        desc: descripcion,
        priority: presupuestoStats.estado === 'danger' ? 'critical' : 'warning',
        module: 'presupuesto',
        icon: 'fas fa-chart-line',
        submodule: '1.4 Presupuesto'
      });

      // LOG DE DEPURACIÓN: Alerta de presupuesto
      console.log(`[DASHBOARD] 📋 [PRESUPUESTO] Alerta agregada:`, {
        titulo: titulo,
        descripcion: descripcion,
        totalAsignado: presupuestoStats.totalAsignado,
        totalEjecutado: presupuestoStats.totalEjecutado,
        porcentajeEjecucion: presupuestoStats.porcentajeEjecucion,
        saldoDisponible: presupuestoStats.saldoDisponible,
        estado: presupuestoStats.estado,
        alertas: presupuestoStats.alertas
      });

      dashboard_data.kpis.recursos_alerts += 1;

      if (presupuestoStats.estado === 'danger') {
        dashboard_data.module_status.recursos = 'danger';
      } else if (dashboard_data.module_status.recursos !== 'danger') {
        dashboard_data.module_status.recursos = 'warning';
      }
    } else {
      // LOG DE DEPURACIÓN: Sin alertas de presupuesto
      console.log(`[DASHBOARD] ✅ [PRESUPUESTO] Sin alertas - Ejecución: ${presupuestoStats.porcentajeEjecucion}%`);
    }

    // ========================================================================
    // 5. AFILIACIÓN SSSI - Usar calculateAfiliacionStats
    // ========================================================================
    const afiliacionStats = await calculateAfiliacionStats(rootPath, companyName);

    // Si hay alertas de afiliación, agregar tarea
    if (afiliacionStats.estado !== 'ok' || afiliacionStats.alertas.length > 0) {
      let titulo = `Afiliación SSSI: ${afiliacionStats.planillaMesEnCurso ? 'Al día' : 'Pendiente'}`;
      let descripcion = `Planillas registradas: ${afiliacionStats.totalPlanillas}`;

      if (afiliacionStats.alertas.length > 0) {
        descripcion += ` | Alertas: ${afiliacionStats.alertas.join(', ')}`;
      }

      dashboard_data.tasks.push({
        title: titulo,
        desc: descripcion,
        priority: afiliacionStats.estado === 'danger' ? 'critical' : 'warning',
        module: 'afiliacion',
        icon: 'fas fa-file-invoice',
        submodule: '1.1.4 Afiliación al SSSI'
      });

      dashboard_data.kpis.recursos_alerts += 1;

      // LOG DE DEPURACIÓN: Alerta de afiliación agregada
      console.log(`[DASHBOARD] 📋 [AFILIACIÓN] Alerta agregada:`, {
        titulo: titulo,
        descripcion: descripcion,
        priority: afiliacionStats.estado === 'danger' ? 'critical' : 'warning',
        totalPlanillas: afiliacionStats.totalPlanillas,
        planillaMesEnCurso: afiliacionStats.planillaMesEnCurso,
        ultimoMesRegistrado: afiliacionStats.ultimoMesRegistrado,
        alertas: afiliacionStats.alertas
      });

      if (afiliacionStats.estado === 'danger') {
        dashboard_data.module_status.recursos = 'danger';
      } else if (dashboard_data.module_status.recursos !== 'danger') {
        dashboard_data.module_status.recursos = 'warning';
      }
    } else {
      // LOG DE DEPURACIÓN: Afiliación al día
      console.log(`[DASHBOARD] ✅ [AFILIACIÓN] Al día - Planilla del mes en curso encontrada`);
    }

    // ========================================================================
    // 6. VERIFICAR ACTAS COPASST Y COMITÉ DE CONVIVENCIA
    // ========================================================================
    const actasPath = path.join(rootPath, '1. Recursos');

    // ------------------------------------------------------------------------
    // 6.1 VERIFICAR COPASST
    // ------------------------------------------------------------------------
    const copasstPath = path.join(actasPath, '1.1.6 Conformación de Copasst');
    
    if (fs.existsSync(copasstPath)) {
      // 6.1.1 Verificar período vigente (elección cada 2 años)
      const constitucionPath = path.join(copasstPath, 'Constitución');
      const periodoCOPASST = verifyCommitteePeriod(constitucionPath, 'COPASST');
      
      console.log(`[DASHBOARD] 🔍 [COPASST] Período verificado:`, periodoCOPASST);
      
      if (!periodoCOPASST.yearUltima) {
        // No se encontró acta de elección/constitución
        dashboard_data.tasks.push({
          title: "COPASST: Sin Acta de Elección/Constitución",
          desc: "No se encontró acta de elección o constitución de COPASST. Requisito normativo obligatorio.",
          priority: "critical",
          module: "copasst",
          icon: "fas fa-users",
          submodule: "1.1.6 Conformación de Copasst"
        });
        dashboard_data.module_status.recursos = "danger";
        dashboard_data.kpis.recursos_alerts += 1;
        
        console.log(`[DASHBOARD] 📋 [COPASST] Alerta crítica: Sin acta de elección`);
      } else if (!periodoCOPASST.vigente) {
        // Período vencido (más de 2 años)
        dashboard_data.tasks.push({
          title: `COPASST: Período vencido (${periodoCOPASST.yearUltima}-${periodoCOPASST.yearUltima + 2})`,
          desc: `Última elección: ${periodoCOPASST.yearUltima}. Período máximo: 2 años. Próxima elección requerida: Antes de diciembre ${periodoCOPASST.yearUltima + 2}`,
          priority: "critical",
          module: "copasst",
          icon: "fas fa-users",
          submodule: "1.1.6 Conformación de Copasst"
        });
        dashboard_data.module_status.recursos = "danger";
        dashboard_data.kpis.recursos_alerts += 1;
        
        console.log(`[DASHBOARD] 📋 [COPASST] Alerta crítica: Período vencido`);
      } else if (periodoCOPASST.porVencer) {
        // Período por vencer (alerta temprana)
        dashboard_data.tasks.push({
          title: `COPASST: Período por vencer (${periodoCOPASST.yearUltima}-${periodoCOPASST.yearUltima + 2})`,
          desc: `Última elección: ${periodoCOPASST.yearUltima}. Renovación requerida antes de diciembre ${periodoCOPASST.yearUltima + 2}`,
          priority: "warning",
          module: "copasst",
          icon: "fas fa-users",
          submodule: "1.1.6 Conformación de Copasst"
        });
        dashboard_data.kpis.recursos_alerts += 1;

        console.log(`[DASHBOARD] 📋 [COPASST] Alerta warning: Período por vencer`);
      } else {
        // Período vigente - Agregar alerta informativa
        dashboard_data.tasks.push({
          title: `COPASST: Constitución al día (Período ${periodoCOPASST.yearUltima}-${periodoCOPASST.yearUltima + 2})`,
          desc: `Última elección: ${periodoCOPASST.yearUltima}. Próxima renovación: Diciembre ${periodoCOPASST.yearUltima + 2}.`,
          priority: "info",
          module: "copasst",
          icon: "fas fa-check-circle",
          submodule: "1.1.6 Conformación de Copasst"
        });
        dashboard_data.kpis.recursos_alerts += 1;
        console.log(`[DASHBOARD] ✅ [COPASST] Período vigente (${periodoCOPASST.yearUltima}-${periodoCOPASST.yearUltima + 2})`);
      }
      
      // 6.1.2 Verificar reuniones mensuales (SIEMPRE, independientemente del período)
      const reunionesCOPASST = verifyCOPASSTMeetings(copasstPath, currentYear);
      console.log(`[DASHBOARD] 🔍 [COPASST] Reuniones verificadas:`, reunionesCOPASST);

      if (!reunionesCOPASST.cumple && reunionesCOPASST.mesesFaltantes.length > 0) {
        const mesesFaltantesStr = reunionesCOPASST.mesesFaltantes.join(', ');
        dashboard_data.tasks.push({
          title: `COPASST: Sin reunión desde ${reunionesCOPASST.ultimoMes || 'Enero'} ${currentYear}`,
          desc: `Última acta registrada: ${reunionesCOPASST.ultimoMes || 'Ninguna'} ${currentYear}. Mes actual: ${numberToMonth(currentMonth)} ${currentYear}. Requisito: Reuniones mensuales. Meses sin acta: ${mesesFaltantesStr}`,
          priority: "critical",
          module: "copasst",
          icon: "fas fa-calendar-times",
          submodule: "1.1.6 Conformación de Copasst"
        });
        dashboard_data.module_status.recursos = "danger";
        dashboard_data.kpis.recursos_alerts += 1;

        console.log(`[DASHBOARD] 📋 [COPASST] Alerta crítica: Sin reunión mensual`);
      } else if (!reunionesCOPASST.cumple && reunionesCOPASST.ultimoMesNumero === 0) {
        // No hay ninguna acta registrada en el año
        dashboard_data.tasks.push({
          title: `COPASST: Sin reuniones registradas en ${currentYear}`,
          desc: `No se encontró ninguna acta de reunión registrada en ${currentYear}. Requisito: Reuniones mensuales.`,
          priority: "critical",
          module: "copasst",
          icon: "fas fa-calendar-times",
          submodule: "1.1.6 Conformación de Copasst"
        });
        dashboard_data.module_status.recursos = "danger";
        dashboard_data.kpis.recursos_alerts += 1;

        console.log(`[DASHBOARD] 📋 [COPASST] Alerta crítica: Sin reuniones en el año`);
      } else {
        console.log(`[DASHBOARD] ✅ [COPASST] Reuniones al día: ${reunionesCOPASST.message}`);
      }
    } else {
      console.log(`[DASHBOARD] ⚠️ [COPASST] Carpeta NO existe: ${copasstPath}`);
    }

    // ------------------------------------------------------------------------
    // 6.2 VERIFICAR COMITÉ DE CONVIVENCIA
    // ------------------------------------------------------------------------
    // NOTA: Se verifican ambas variaciones del nombre para mayor resiliencia
    const convivenciaPath1 = path.join(actasPath, '1.1.8 Comité de Convivencia');
    const convivenciaPath2 = path.join(actasPath, '1.1.8 Conformación de Comite de Convivencia');
    const convivenciaPath = fs.existsSync(convivenciaPath1) ? convivenciaPath1 : convivenciaPath2;
    console.log(`[DASHBOARD] 🔍 [COMITÉ CONVIVENCIA] Verificando ruta: ${convivenciaPath}`);

    if (fs.existsSync(convivenciaPath)) {
      console.log(`[DASHBOARD] ✅ [COMITÉ CONVIVENCIA] Carpeta encontrada`);
      
      // 6.2.1 Verificar período vigente (elección cada 2 años)
      const constitucionPath = path.join(convivenciaPath, 'Constitución');
      const periodoConvivencia = verifyCommitteePeriod(constitucionPath, 'COMITÉ CONVIVENCIA');
      
      console.log(`[DASHBOARD] 🔍 [COMITÉ CONVIVENCIA] Período verificado:`, periodoConvivencia);
      
      if (!periodoConvivencia.yearUltima) {
        // No se encontró acta de elección/constitución
        dashboard_data.tasks.push({
          title: "Comité: Sin Acta de Elección/Constitución",
          desc: "No se encontró acta de elección o constitución del Comité. Requisito normativo obligatorio.",
          priority: "critical",
          module: "comite_convivencia",
          icon: "fas fa-handshake",
          submodule: "1.1.8 Conformación de Comite de Convivencia"
        });
        dashboard_data.module_status.recursos = "danger";
        dashboard_data.kpis.recursos_alerts += 1;
        
        console.log(`[DASHBOARD] 📋 [COMITÉ CONVIVENCIA] Alerta crítica: Sin acta de elección`);
      } else if (!periodoConvivencia.vigente) {
        // Período vencido (más de 2 años)
        dashboard_data.tasks.push({
          title: `Comité: Período vencido (${periodoConvivencia.yearUltima}-${periodoConvivencia.yearUltima + 2})`,
          desc: `Última elección: ${periodoConvivencia.yearUltima}. Período máximo: 2 años. Próxima elección requerida: Antes de diciembre ${periodoConvivencia.yearUltima + 2}`,
          priority: "critical",
          module: "comite_convivencia",
          icon: "fas fa-handshake",
          submodule: "1.1.8 Conformación de Comite de Convivencia"
        });
        dashboard_data.module_status.recursos = "danger";
        dashboard_data.kpis.recursos_alerts += 1;
        
        console.log(`[DASHBOARD] 📋 [COMITÉ CONVIVENCIA] Alerta crítica: Período vencido`);
      } else if (periodoConvivencia.porVencer) {
        // Período por vencer (alerta temprana)
        dashboard_data.tasks.push({
          title: `Comité: Período por vencer (${periodoConvivencia.yearUltima}-${periodoConvivencia.yearUltima + 2})`,
          desc: `Última elección: ${periodoConvivencia.yearUltima}. Renovación requerida antes de diciembre ${periodoConvivencia.yearUltima + 2}`,
          priority: "warning",
          module: "comite_convivencia",
          icon: "fas fa-handshake",
          submodule: "1.1.8 Conformación de Comite de Convivencia"
        });
        dashboard_data.kpis.recursos_alerts += 1;

        console.log(`[DASHBOARD] 📋 [COMITÉ CONVIVENCIA] Alerta warning: Período por vencer`);
      } else {
        // Constitución vigente - Agregar alerta informativa
        dashboard_data.tasks.push({
          title: `Comité: Constitución al día (Período ${periodoConvivencia.yearUltima}-${periodoConvivencia.yearUltima + 2})`,
          desc: `Última elección: ${periodoConvivencia.yearUltima}. Próxima renovación: Diciembre ${periodoConvivencia.yearUltima + 2}.`,
          priority: "info",
          module: "comite_convivencia",
          icon: "fas fa-check-circle",
          submodule: "1.1.8 Conformación de Comite de Convivencia"
        });
        dashboard_data.kpis.recursos_alerts += 1;
        console.log(`[DASHBOARD] ✅ [COMITÉ CONVIVENCIA] Período vigente (${periodoConvivencia.yearUltima}-${periodoConvivencia.yearUltima + 2})`);
      }

      // 6.2.2 Verificar reuniones mensuales (SIEMPRE, independientemente del período)
      const reunionesConvivencia = verifyConvivenciaMeetings(convivenciaPath, currentYear);
      console.log(`[DASHBOARD] 🔍 [COMITÉ CONVIVENCIA] Reuniones verificadas:`, reunionesConvivencia);

      if (!reunionesConvivencia.cumple && reunionesConvivencia.mesesFaltantes.length > 0) {
        const mesesFaltantesStr = reunionesConvivencia.mesesFaltantes.join(', ');
        dashboard_data.tasks.push({
          title: `Comité: Sin reunión desde ${reunionesConvivencia.ultimoMes || 'Ninguna'} ${reunionesConvivencia.ultimoMesYear || currentYear}`,
          desc: `Última acta registrada: ${reunionesConvivencia.ultimoMes || 'Ninguna'} ${reunionesConvivencia.ultimoMesYear || currentYear - 1}. Mes actual: ${numberToMonth(currentMonth)} ${currentYear}. Requisito: Reuniones mensuales. Meses sin acta: ${mesesFaltantesStr}`,
          priority: "critical",
          module: "comite_convivencia",
          icon: "fas fa-calendar-times",
          submodule: "1.1.8 Conformación de Comite de Convivencia"
        });
        dashboard_data.module_status.recursos = "danger";
        dashboard_data.kpis.recursos_alerts += 1;

        console.log(`[DASHBOARD] 📋 [COMITÉ CONVIVENCIA] Alerta crítica: Sin reunión mensual`);
      } else if (!reunionesConvivencia.cumple && reunionesConvivencia.ultimoMesNumero === 0) {
        // No hay ninguna acta registrada en el año
        dashboard_data.tasks.push({
          title: `Comité: Sin reuniones registradas en ${currentYear}`,
          desc: `No se encontró ninguna acta de reunión registrada en ${currentYear}. Requisito: Reuniones mensuales.`,
          priority: "critical",
          module: "comite_convivencia",
          icon: "fas fa-calendar-times",
          submodule: "1.1.8 Conformación de Comite de Convivencia"
        });
        dashboard_data.module_status.recursos = "danger";
        dashboard_data.kpis.recursos_alerts += 1;

        console.log(`[DASHBOARD] 📋 [COMITÉ CONVIVENCIA] Alerta crítica: Sin reuniones en el año`);
      } else {
        console.log(`[DASHBOARD] ✅ [COMITÉ CONVIVENCIA] Reuniones al día: ${reunionesConvivencia.message}`);
      }
    } else {
      console.log(`[DASHBOARD] ⚠️ [COMITÉ CONVIVENCIA] Carpeta NO existe: ${convivenciaPath}`);
    }


    // ========================================================================
    // 📦829 · GESTIÓN INTEGRAL — este módulo nunca reportaba pendientes al
    // dashboard. El mapa del renderer aceptaba las etiquetas "plan-trabajo",
    // "rendicion" y "politica", pero NINGUNA tarea las usaba: por eso el panel
    // decía "0 punto(s) por gestionar" al filtrar por Gestión Integral, y la
    // tarjeta decía "OK" porque module_status estaba fijo en "ok" y nadie lo
    // calculaba. Acá se usan los MISMOS datos que ya consume el home del módulo
    // (get-gestion-integral-stats): son las mismas seis funciones calculateXxx,
    // así que el home y el dashboard no se contradicen.
    //
    // Cada tarea se empuja SOLO si hay algo pendiente, igual que hace Recursos.
    // El patrón es el de siempre: el número se pregunta primero, y la tarea se
    // arma con title / desc / priority / module / submodule.
    //
    // OJO con el submódulo: navigateToModule() saca el código con un regex
    // ("2.1.1 Política del SG-SST" -> "2.1.1") y lo busca en el maestro. Por eso
    // el string tiene que llevar el código correcto, no un título suelto.
    // ========================================================================
    let giPendientes = 0;
    let giCriticas = 0;
    const _giPush = (tarea) => {
      dashboard_data.tasks.push(tarea);
      giPendientes++;
      if (tarea.priority === 'critical') giCriticas++;
    };

    // planTrabajoStats ya se calculo mas arriba (seccion 1b): se reusa en vez
    // de volver a leer el Excel del plan.
    const [giPolitica, giObjetivos, giRendicion, giEvalInicial, giCambios] = await Promise.all([
      calculatePoliticaStats(rootPath),
      calculateObjetivosStats(rootPath, companyName),
      calculateRendicionCuentasStats(rootPath),
      calculateEvaluacionInicialStats(rootPath),
      calculateCambioStats(companyName)
    ]);

    // 2.1.1 Política del SG-SST
    if (giPolitica && giPolitica.actualizada === false) {
      _giPush({
        title: 'Política del SG-SST sin actualizar',
        desc: giPolitica.documento_encontrado
          ? 'El documento está en la carpeta pero no tiene fecha de actualización registrada.'
          : 'No se encontró el documento de política en la carpeta de la empresa.',
        priority: 'warning',
        module: 'politica',
        icon: 'fas fa-file-contract',
        submodule: '2.1.1 Politica del SG-SST'
      });
    }

    // 2.2.1 Objetivos SST
    const objTotal = (giObjetivos && giObjetivos.total) || 0;
    const objCumplidos = (giObjetivos && giObjetivos.cumplidos) || 0;
    if (objTotal > 0 && objCumplidos < objTotal) {
      _giPush({
        title: `${objTotal - objCumplidos} de ${objTotal} objetivos sin cumplir`,
        desc: `Cumplimiento actual: ${giObjetivos.porcentaje}% (umbral del 70%).`,
        priority: giObjetivos.porcentaje < 50 ? 'critical' : 'warning',
        module: 'objetivos',
        icon: 'fas fa-bullseye',
        submodule: '2.2.1 Objetivos SST'
      });
    }

    // 2.3.1 Evaluación inicial del SG-SST
    const ei = (giEvalInicial && giEvalInicial.combinado) || {};
    if ((ei.hallazgosCriticos || 0) > 0) {
      _giPush({
        title: `${ei.hallazgosCriticos} hallazgos críticos sin cerrar`,
        desc: `Cumplimiento combinado: ${ei.cumplimiento}% de ${ei.totalHallazgos} hallazgos evaluados.`,
        priority: 'critical',
        module: 'evaluacion-inicial',
        icon: 'fas fa-clipboard-check',
        submodule: '2.3.1 Evaluación inicial del SG-SST'
      });
    }

    // 2.4.1 Plan de Trabajo Anual (reusa planTrabajoStats, ya calculado)
    const giPlanPend = (planTrabajoStats && planTrabajoStats.celdasPendientes) || 0;
    if (giPlanPend > 0) {
      _giPush({
        title: `${giPlanPend} celdas del Plan de Trabajo pendientes`,
        desc: `Avance ${planTrabajoStats.porcentajeAvanceCeldas}% · ${planTrabajoStats.celdasEjecutadas} de ${planTrabajoStats.celdasProgramadas} celdas cumplidas.`,
        priority: (planTrabajoStats.porcentajeAvanceCeldas || 0) < 50 ? 'warning' : 'info',
        module: 'plan-trabajo',
        icon: 'fas fa-calendar-day',
        submodule: '2.4.1 Plan de Trabajo Anual'
      });
    }

    // 2.6.1 Rendición de cuentas
    if (giRendicion && giRendicion.disponible && giRendicion.actas_realizadas === 0) {
      _giPush({
        title: 'Rendición de cuentas sin actas registradas',
        desc: giRendicion.proxima_fecha
          ? `No hay actas. Próxima fecha programada: ${giRendicion.proxima_fecha}.`
          : 'No hay actas de rendición de cuentas registradas.',
        priority: 'warning',
        module: 'rendicion',
        icon: 'fas fa-clipboard-list',
        submodule: '2.6.1 Rendición de cuentas'
      });
    }

    // 2.11.1 Gestión del Cambio
    if (giCambios && (giCambios.pending || 0) > 0) {
      _giPush({
        title: `${giCambios.pending} solicitudes de cambio en pipeline`,
        desc: `Solicitudes sin cerrar de ${giCambios.total || giCambios.pending} registradas. Requieren seguimiento.`,
        priority: 'info',
        module: 'cambio',
        icon: 'fas fa-code-branch',
        submodule: '2.11.1 Gestión del Cambio'
      });
    }

    // La tarjeta del módulo: antes decía "ok" siempre, sin mirar nada.
    dashboard_data.kpis.gestion_integral_alerts = giPendientes;
    dashboard_data.module_status["gestion-integral"] =
      giCriticas > 0 ? "danger" : (giPendientes > 0 ? "warning" : "ok");
    sendLog(`[DASHBOARD] 📊 Gestión Integral: ${giPendientes} pendientes ` +
      `(${giCriticas} críticos) · estado=${dashboard_data.module_status["gestion-integral"]}`, 'INFO');
  } catch (error) {
    console.error(`[DASHBOARD ALERTAS] Error calculando alertas: ${error.message}`);
    sendLog(`[DASHBOARD ALERTAS] Error: ${error.message}`, 'ERROR');
  }

  // ========================================================================
  // ORDENAR TAREAS POR PRIORIDAD
  // ========================================================================
  const priority_map = { 'critical': 0, 'warning': 1, 'info': 2 };
  // 📦829-fix2 · Esto era (priority_map[a.priority] || 3). El problema es que
  // el peso de "critical" es 0 y en JavaScript 0 es FALSO: `0 || 3` daba 3,
  // así que los críticos se ordenaban de ÚLTIMOS, debajo de los "Atención".
  // Ahora lo desconocido vale 3 y el 0 se respeta.
  const pesoPrioridad = (t) => {
    const p = priority_map[t.priority];
    return p === undefined ? 3 : p;
  };
  dashboard_data.tasks.sort((a, b) => pesoPrioridad(a) - pesoPrioridad(b));

  // ========================================================================
  // ACTUALIZAR ESTADO GENERAL
  // ========================================================================
  const critical_count = dashboard_data.tasks.filter(t => t.priority === 'critical').length;
  if (critical_count > 0) {
    dashboard_data.overall_status = 'critical';
  } else if (dashboard_data.tasks.length > 0) {
    dashboard_data.overall_status = 'warning';
  } else {
    dashboard_data.overall_status = 'ok';
  }

  // LOG FINAL: Resumen de KPIs de Recursos
  sendLog(`[DASHBOARD] ✅ KPIs Recursos: capacitaciones_alertas=${dashboard_data.kpis.capacitaciones_alertas}, recursos_alerts=${dashboard_data.kpis.recursos_alerts}`, 'INFO');

  // LOG DE DEPURACIÓN: Resumen completo de alertas
  console.log(`[DASHBOARD] 📊 ========= RESUMEN DE ALERTAS GENERADAS =========`);
  console.log(`[DASHBOARD] 📊 Empresa: ${companyName}`);
  console.log(`[DASHBOARD] 📊 Total alertas: ${dashboard_data.tasks.length}`);
  console.log(`[DASHBOARD] 📊 Recursos alerts: ${dashboard_data.kpis.recursos_alerts}`);
  console.log(`[DASHBOARD] 📊 Gestión salud alerts: ${dashboard_data.kpis.gestion_salud_alerts}`);
  console.log(`[DASHBOARD] 📊 Estado general: ${dashboard_data.overall_status}`);
  
  if (dashboard_data.tasks.length > 0) {
    console.log(`[DASHBOARD] 📊 --- DETALLE DE TAREAS ---`);
    dashboard_data.tasks.forEach((task, index) => {
      console.log(`[DASHBOARD] 📊 [${index + 1}] ${task.priority.toUpperCase()}: ${task.title}`);
      console.log(`[DASHBOARD] 📊     Módulo: ${task.module} | Submódulo: ${task.submodule}`);
      console.log(`[DASHBOARD] 📊     Descripción: ${task.desc}`);
    });
  } else {
    console.log(`[DASHBOARD] 📊 ✅ SIN ALERTAS - Todo en orden`);
  }
  console.log(`[DASHBOARD] 📊 ================================================`);

  return dashboard_data;
}

/**
 * Obtiene detalles de capacitaciones para calcular vencidas y próximas
 */
async function obtenerCapacitacionesDetalladas(basePath) {
  const capacitaciones = [];
  const today = new Date();

  try {
    if (!basePath) return capacitaciones;

    const recursosPath = path.join(basePath, '1. Recursos');
    let targetPath = path.join(recursosPath, '1.2.1 Programa de capacitación Anual');

    if (!fs.existsSync(targetPath)) {
      if (fs.existsSync(recursosPath)) {
        const subs = await fsp.readdir(recursosPath);
        let capFolder = subs.find(s => s.startsWith('1.2.1') && s.toLowerCase().includes('capacita'));
        if (!capFolder) {
          capFolder = subs.find(s => (s.includes('1.2') || s.toLowerCase().includes('capacita')) && !s.startsWith('.'));
        }
        if (capFolder) targetPath = path.join(recursosPath, capFolder);
      }
    }

    if (!fs.existsSync(targetPath)) return capacitaciones;

    const files = await fsp.readdir(targetPath);
    const excelFile = files.find(f =>
      (f.toLowerCase().includes('act-fo-005') || f.toLowerCase().includes('cronograma')) &&
      !f.startsWith('~$') &&
      (f.endsWith('.xlsx') || f.endsWith('.xls'))
    );

    if (!excelFile) return capacitaciones;

    const workbook = xlsx.readFile(path.join(targetPath, excelFile));
    let sheetName = workbook.SheetNames.find(s =>
      s.toLowerCase().includes('matriz cap') && s.includes(new Date().getFullYear().toString())
    );
    if (!sheetName) {
      sheetName = workbook.SheetNames.find(s => s.includes(new Date().getFullYear().toString()));
    }
    if (!sheetName) sheetName = workbook.SheetNames[0];

    const worksheet = workbook.Sheets[sheetName];
    const data = xlsx.utils.sheet_to_json(worksheet, { header: 1 });

    // Empezar en fila 6 (índice 5)
    for (let i = 5; i < data.length; i++) {
      const row = data[i];
      if (!Array.isArray(row) || row.length < 2) continue;

      const nombre = row[1];
      if (!nombre || typeof nombre !== 'string' || nombre.includes('Nombre de la capacitación')) continue;
      if (nombre.toLowerCase().trim() === 'total') break;

      // Obtener fecha
      let fecha = null;
      const fechaVal = row[3];
      if (fechaVal) {
        // Usar la misma fórmula de conversión que el renderer para evitar errores de timezone
        if (typeof fechaVal === 'number' && fechaVal >= 1) {
          const utcDate = new Date((fechaVal - 25569) * 86400 * 1000);
          fecha = new Date(utcDate.getUTCFullYear(), utcDate.getUTCMonth(), utcDate.getUTCDate());
        } else if (fechaVal instanceof Date) {
          fecha = fechaVal;
        } else if (typeof fechaVal === 'string') {
          const parsed = new Date(fechaVal);
          if (!isNaN(parsed.getTime())) fecha = parsed;
        }
      }

      // Obtener estado
      const estadoVal = row[8];
      let realizada = false;
      if (estadoVal && typeof estadoVal === 'string') {
        const estadoStr = estadoVal.toLowerCase();
        realizada = estadoStr.includes('ejecutado') || estadoStr.includes('realizado') || estadoStr.includes('completado');
      }

      // Obtener tema
      const tema = row[1] || '';

      // Log de depuración para verificar conversión de fechas
      if (fechaVal && typeof fechaVal === 'number') {
        sendLog(`[DASHBOARD] 🔍 Fecha raw (Excel): ${fechaVal}, Fecha convertida: ${fecha ? fecha.toISOString().split('T')[0] : 'null'}`, 'INFO');
      }

      // Calcular si está vencida o próxima
      // IMPORTANTE: Solo marcar como vencida si TIENE fecha y está en el pasado y no se realizó
      let vencida = false;
      let proxima_7 = false;
      let proxima_15 = false;

      if (fecha) {
        const diffTime = fecha - today;
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

        vencida = fecha < today && !realizada;
        proxima_7 = diffDays >= 0 && diffDays <= 7 && !realizada;
        proxima_15 = diffDays > 7 && diffDays <= 15 && !realizada;

        // Log para depuración de capacitaciones vencidas
        if (vencida) {
          sendLog(`[DASHBOARD] ⚠️ Capacitación VENCIDA detectada: "${tema}" - Fecha programada: ${fecha.toISOString().split('T')[0]} - Días de retraso: ${Math.abs(diffDays)}`, 'WARN');
        }
      } else {
        // Si no hay fecha, no se puede determinar si está vencida
        sendLog(`[DASHBOARD] ℹ️ Capacitación sin fecha: "${tema}" - No se puede determinar estado`, 'INFO');
      }

      capacitaciones.push({
        tema: tema,
        fecha: fecha,
        realizada: realizada,
        vencida: vencida,
        proxima_7: proxima_7,
        proxima_15: proxima_15
      });
    }
  } catch (e) {
    console.error(`[DASHBOARD] Error obteniendo capacitaciones: ${e.message}`);
  }

  // LOG DE AUDITORÍA: Conteo final para debugging
  const realizadas = capacitaciones.filter(c => c.realizada).length;
  const pendientes = capacitaciones.filter(c => !c.realizada).length;
  const vencidas = capacitaciones.filter(c => c.vencida).length;
  sendLog(`[DASHBOARD] 📊 Capacitaciones procesadas: ${capacitaciones.length} total (${realizadas} realizadas, ${pendientes} pendientes, ${vencidas} vencidas)`, 'INFO');

  return capacitaciones;
}

// ===============================
// 📊 DASHBOARD SCANNER HANDLER
// ===============================
ipcMain.handle('get-dashboard-summary', async (event, companyName) => {
  console.log(`[DASHBOARD] Escaneando datos para: ${companyName}`);

  // 📦1176 · La ruta de la empresa se declara FUERA del try: si la
  // carpeta no está (el Drive desconectado o la carpeta movida), el
  // mensaje tiene que poder decir cuál es, no escupir un ENOENT crudo.
  var companyPath = null;

  try {
    // 1. Cargar configuración para obtener la ruta de la empresa
    const configData = await fsp.readFile(configPath, 'utf8').catch(() => '{}');
    const config = JSON.parse(configData);

    if (!config.companyPaths || !config.companyPaths[companyName]) {
      throw new Error(`No se encontró configuración para la empresa: ${companyName}`);
    }

    companyPath = config.companyPaths[companyName].root;
    console.log(`[DASHBOARD] Ruta de empresa: ${companyPath}`);

    if (!companyPath) {
      throw new Error('Ruta de empresa no encontrada en configuración');
    }

    // 2. Verificar que la ruta existe
    // 📦1176 · UNA CARPETA QUE NO ESTÁ NO MATA EL PANEL. El Drive puede
    // estar desconectado o la carpeta todavía no existir: antes el
    // ENOENT tumbaba todo el panel (con un error crudo en pantalla) y
    // no se veía NADA, ni los KPIs que sí están en la base. Ahora se
    // avisa y se sigue con lo que se pueda leer.
    var carpetaDisponible = true;
    try {
      await fsp.access(companyPath);
    } catch (accesoErr) {
      carpetaDisponible = false;
      sendLog(`[DASHBOARD] La carpeta de la empresa no está disponible: ${accesoErr.message}`, 'WARN');
    }

    // 3. USAR FUNCIÓN JAVASCRIPT EN LUGAR DE PYTHON
    console.log(`[DASHBOARD] Calculando alertas con funciones JavaScript...`);
    const result = await getDashboardAlertas(companyPath, companyName);

    console.log(`[DASHBOARD] Escaneo completado exitosamente`);
    console.log(`[DASHBOARD] KPIs:`, result.kpis);
    console.log(`[DASHBOARD] Recursos Alerts:`, result.kpis?.recursos_alerts);
    console.log(`[DASHBOARD] Tareas:`, result.tasks.length);

    // 📦1176 · El aviso viaja con los datos: la vista lo dice chiquito,
    // al lado de las tareas, y el panel sigue sirviendo lo que sí se pudo
    // leer. No es un error: es un "no pude leer esto".
    result.aviso = carpetaDisponible ? null
      : ('No se pudo leer la carpeta de la empresa (' + companyPath + '): verificá que el disco con las carpetas esté conectado. Los datos que no viven en esa carpeta no se muestran.');

    return { success: true, data: result };

  } catch (error) {
    console.error(`[DASHBOARD] Error crítico: ${error.message}`);
    // 📦1176 · La traza queda en el log: sin ella un ENOENT no dice de
    // dónde salió, y el error crudo no se muestra en pantalla.
    sendLog(`[DASHBOARD] Error crítico: ${error.message} | STACK: ${error.stack || ''}`, 'ERROR');
    const esRuta = error && (error.code === 'ENOENT' || error.code === 'ENOTDIR');
    return {
      success: false,
      error: esRuta
        ? ('No se pudo leer la carpeta de la empresa (' + (companyPath || 'ruta desconocida') +
           '). Verificá que el disco con las carpetas de la empresa esté conectado y que la ruta exista.')
        : error.message
    };
  }
});

// Helper para ejecutar Python y devolver JSON
async function runPythonScript(scriptPath, args) {
  return new Promise((resolve, reject) => {
    // Obtener ruta de Python dinámicamente
    getPython().then(pythonPath => {
      console.log(`[DASHBOARD] Usando Python: ${pythonPath}`);
      console.log(`[DASHBOARD] Script: ${scriptPath}`);
      console.log(`[DASHBOARD] Args: ${JSON.stringify(args)}`);
      
      // Verificar que el script existe
      if (!fs.existsSync(scriptPath)) {
        console.error(`[DASHBOARD] El script no existe: ${scriptPath}`);
        resolve({ error: `Script no encontrado: ${scriptPath}` });
        return;
      }
      
      const pythonProcess = spawn(pythonPath, [scriptPath, ...args], {
        cwd: path.dirname(scriptPath),
        env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
        windowsHide: true
      });

      let stdoutData = '';
      let stderrData = '';

      pythonProcess.stdout.on('data', (data) => {
        stdoutData += data.toString();
        console.log(`[PYTHON STDOUT] ${data}`);
      });

      pythonProcess.stderr.on('data', (data) => {
        stderrData += data.toString();
        console.error(`[PYTHON STDERR] ${data}`);
      });

      pythonProcess.on('close', (code) => {
        console.log(`[PYTHON] Exit code: ${code}`);
        if (code !== 0) {
          console.error(`[PYTHON] Exit code: ${code}`);
          resolve({ error: stderrData || `Python exit code: ${code}` });
        } else {
          try {
            const jsonData = JSON.parse(stdoutData);
            resolve(jsonData);
          } catch (e) {
            console.error('[PYTHON] Error parseando JSON:', e);
            console.error('[PYTHON] stdout:', stdoutData);
            resolve({ error: 'JSON Parse Error: ' + e.message });
          }
        }
      });
    }).catch(err => {
      console.error('[DASHBOARD] Error obteniendo Python:', err);
      resolve({ error: `No se pudo encontrar Python: ${err.message}` });
    });
  });
}


// Manejar lectura de carpetas de documentos (versión corregida y unificada)
ipcMain.handle('get-document-folders', async (event, payload) => {
  const { companyName, moduleName, submoduleName } = payload;
  sendLog(`[MAIN][get-document-folders] Solicitud unificada para: Empresa=${companyName}, Módulo=${moduleName}, Submódulo=${submoduleName}`, 'INFO');

  try {
    // --- 1. Encontrar la ruta del submódulo (lógica de 'find-submodule-path') ---
    const configData = await fsp.readFile(configPath, 'utf8').catch(() => '{}');
    const config = JSON.parse(configData);

    if (!config.companyPaths || !config.companyPaths[companyName]) {
      throw new Error(`No se encontró configuración para la empresa: ${companyName}`);
    }
    const actualCompanyStructure = config.companyPaths[companyName]?.structure?.structure;
    if (!actualCompanyStructure) {
        throw new Error(`La estructura de directorios para la empresa '${companyName}' es inválida o no está mapeada.`);
    }

    const submoduleCodeMatch = submoduleName.match(/^[0-9.]+/);
    if (!submoduleCodeMatch) {
      throw new Error(`Formato de nombre de submódulo inválido: ${submoduleName}`);
    }
    const code = submoduleCodeMatch[0];
    sendLog(`[MAIN][get-document-folders] Código de submódulo extraído: '${code}'`, 'DEBUG');

    let submodulePath = null;
    // Búsqueda específica para módulos que actúan como carpetas contenedoras
    if (moduleName === "Recursos") {
      const resourcesFolderName = "1. Recursos";
      if (actualCompanyStructure.subdirectories && actualCompanyStructure.subdirectories[resourcesFolderName]) {
          const resourcesFolderNode = actualCompanyStructure.subdirectories[resourcesFolderName];
          submodulePath = searchInStructure(resourcesFolderNode, code);
          if(submodulePath) sendLog(`[MAIN][get-document-folders] Ruta encontrada dentro de '${resourcesFolderName}': ${submodulePath}`, 'DEBUG');
      }
    }
    // Fallback: buscar en toda la estructura si no se encontró antes
    if (!submodulePath) {
      submodulePath = searchInStructure(actualCompanyStructure, code);
      if(submodulePath) sendLog(`[MAIN][get-document-folders] Ruta encontrada en la estructura raíz: ${submodulePath}`, 'DEBUG');
    }

    if (!submodulePath) {
      throw new Error(`No se pudo encontrar la ruta para el submódulo '${submoduleName}' en la estructura de la empresa.`);
    }
    sendLog(`[MAIN][get-document-folders] Ruta resuelta: ${submodulePath}`, 'INFO');

    // --- 2. Leer el contenido de la ruta encontrada (lógica de 'get-document-folders' original) ---
    const fullPath = submodulePath; // La ruta del mapeo ya es absoluta

    if (!fs.existsSync(fullPath)) {
      sendLog(`[MAIN][get-document-folders] La ruta resuelta no existe en el sistema de archivos: ${fullPath}`, 'ERROR');
      return { success: false, error: `La ruta no existe: ${fullPath}` };
    }

    const items = await fsp.readdir(fullPath, { withFileTypes: true });
    const result = { success: true, folders: [], files: [], path: fullPath };

    for (const item of items) {
      const itemPath = path.join(fullPath, item.name);
      if (item.isDirectory()) {
        result.folders.push({ name: item.name, path: itemPath });
      } else {
        const stats = await fsp.stat(itemPath);
        result.files.push({
          name: item.name,
          path: itemPath,
          size: stats.size,
          modified: stats.mtime,
          extension: path.extname(item.name).substring(1) // Extensión para el icono en el frontend
        });
      }
    }

    sendLog(`[MAIN][get-document-folders] Encontrados ${result.folders.length} carpetas y ${result.files.length} archivos en ${fullPath}`, 'INFO');
    return result;

  } catch (error) {
    sendLog(`[MAIN][get-document-folders] Error crítico: ${error.message}`, 'ERROR');
    return { success: false, error: error.message };
  }
});

// Manejar lectura de datos del archivo de control de remisiones
ipcMain.handle('get-control-remisiones-data', async (event, companyName) => {
  sendLog(`[MAIN] Handler get-control-remisiones-data llamado para empresa: ${companyName}`);

  try {


    // Cargar configuración
    sendLog(`[MAIN] Cargando configuración desde: ${configPath}`);
    const configData = await fsp.readFile(configPath, 'utf8').catch(() => '{}');
    const config = JSON.parse(configData);
    sendLog(`[MAIN] Configuración cargada.`);

    // Buscar mapeo de empresa - USANDO LA ESTRUCTURA CORRECTA
    let basePath = null;

    if (config.companyPaths && config.companyPaths[companyName]) {
      basePath = config.companyPaths[companyName].root || config.companyPaths[companyName].ruta_base;
      sendLog(`[MAIN] Usando ruta base de config.companyPaths[${companyName}]: ${basePath}`);
    }

    if (!basePath) {
      const availableCompanies = config.companyPaths ? Object.keys(config.companyPaths) : [];
      const error = `No se encontró configuración para la empresa "${companyName}". Empresas configuradas: [${availableCompanies.join(', ')}]`;
      throw new Error(error);
    }

    sendLog(`[MAIN] Ruta base encontrada: ${basePath}`);

    // Verificar que la ruta base exista
    await fsp.access(basePath);
    sendLog(`[MAIN] Ruta base verificada exitosamente`);

    // Buscar archivo recursivamente
    const fileName = 'GI-FO-012 CONTROL DE REMISIONES.xlsx';
    sendLog(`[MAIN] Iniciando búsqueda recursiva de: ${fileName}`);
    const excelFilePath = await findFileRecursive(basePath, fileName);

    if (!excelFilePath) {
      throw new Error(`Archivo "${fileName}" no encontrado para empresa "${companyName}" en la ruta "${basePath}"`);
    }

    sendLog(`[MAIN] Archivo Excel encontrado: ${excelFilePath}`);

    // Leer y procesar Excel
    sendLog(`[MAIN] Leyendo archivo Excel...`);
    const workbook = xlsx.readFile(excelFilePath);
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];

    // Obtener el rango de datos
    const range = xlsx.utils.decode_range(worksheet['!ref']);
    sendLog(`[MAIN] Rango de datos en la hoja: ${worksheet['!ref']}`);

    // Definir el rango para leer desde la fila 1 (índice 0)
    const startRow = 0; // Encabezados en fila 1 (índice 0)
    const endRow = range.e.r; // Última fila

    // Crear un nuevo rango que comience desde la fila 1
    const newRange = {
      s: { c: range.s.c, r: startRow }, // Comenzar desde la columna 0, fila 1
      e: { c: range.e.c, r: endRow }    // Terminar en la última columna y fila
    };

    // Convertir el rango a string
    const rangeStr = xlsx.utils.encode_range(newRange);
    sendLog(`[MAIN] Rango para lectura: ${rangeStr}`);

    // Leer los datos desde la fila 1
    const allData = xlsx.utils.sheet_to_json(worksheet, {
      header: 1,
      range: rangeStr
    });

    sendLog(`[MAIN] Datos extraídos. Total filas: ${allData.length}`);

    if (allData.length < 1) {
        sendLog('[MAIN] Archivo Excel no contiene datos suficientes.', 'WARN');
        return {
            success: true,
            headers: [],
            rows: [],
            message: 'Archivo no contiene filas de datos.',
            filePath: excelFilePath,
            companyName
        };
    }

    // La primera fila son los encabezados (fila 1 del Excel)
    const headers = allData[0]; // Fila 1 del Excel
    const expectedColumns = headers.length;

    // 📦778 — Normalizar (pad/truncate) y DESCARTAR filas basura del Excel:
    //   · filas VACÍAS (todas las celdas en blanco)
    //   · ENCABEZADOS REPETIDOS en medio de la hoja
    // El archivo real GI-FO-012 trae una copia del encabezado después de la
    // primera tanda de datos + varias filas vacías; antes se contaban como
    // registros (aparecían como una fila de encabezado "de datos" y engordaban
    // los KPIs). Ver 📦778.
    const normRow = function (row) {
      var r = Array.isArray(row) ? row.slice(0, expectedColumns) : [];
      while (r.length < expectedColumns) r.push('');
      return r;
    };
    const keyDe = function (row) {
      return row.map(function (c) { return String(c == null ? '' : c).trim().toLowerCase(); }).join('\u0001');
    };
    const headerKey = keyDe(normRow(headers));
    const descartadas = { vacias: 0, encabezados: 0 };
    const rows = [];
    const rowNumbers = []; // nº de fila REAL del Excel (1-based) de cada fila válida
    allData.slice(1).forEach(function (raw, idx) {
      const excelRow = idx + 2; // la fila 1 del Excel es el encabezado
      const row = normRow(raw);
      const noVacia = row.some(function (c) { return c !== null && c !== undefined && String(c).trim() !== ''; });
      if (!noVacia) { descartadas.vacias++; return; }
      if (keyDe(row) === headerKey) { descartadas.encabezados++; return; }
      rows.push(row);
      rowNumbers.push(excelRow);
    });

    sendLog(`[MAIN] Encabezados encontrados: ${headers.length} columnas`);
    sendLog(`[MAIN] Filas de datos válidas: ${rows.length} (descartadas: ${descartadas.vacias} vacías, ${descartadas.encabezados} encabezados repetidos)`);

    // Log para depuración
    sendLog(`[MAIN] Primeras 3 filas de datos:`, 'DEBUG');
    for(let i = 0; i < Math.min(3, rows.length); i++) {
      sendLog(`[MAIN] Fila ${i+1}: ${JSON.stringify(rows[i])}`, 'DEBUG');
    }

    return {
      success: true,
      headers: headers,
      rows: rows,
      rowNumbers: rowNumbers,
      filePath: excelFilePath,
      companyName
    };

  } catch (error) {
    sendLog(`[MAIN] Error crítico en get-control-remisiones-data: ${error.message}`, 'ERROR');
    return {
      success: false,
      error: error.message,
      stack: error.stack,
      companyName
    };
  }
});

// Manejar mapeo de directorio
ipcMain.handle('map-directory', async (event, directoryPath) => {
  try {
    console.log('========================================');
    console.log('[MAPEO][MAIN] Handler map-directory llamado');
    console.log(`[MAPEO][MAIN] Directorio a mapear: ${directoryPath}`);
    console.log(`[MAPEO][MAIN] Verificando existencia del directorio...`);

    if (!fs.existsSync(directoryPath)) {
      const errorMsg = `El directorio no existe: ${directoryPath}`;
      console.error(`[MAPEO][MAIN][ERROR] ${errorMsg}`);
      return { success: false, error: errorMsg, log: errorMsg };
    }
    console.log(`[MAPEO][MAIN] Directorio existe: ✅`);

    // Validar Python disponible
    let pythonPath;
    try {
      pythonPath = await getPython();
    } catch (pyError) {
      const errorMsg = 'Python no está instalado en este equipo. Para usar esta función, instale Python 3.10-3.12 desde python.org y agréguelo al PATH.';
      console.error(`[MAPEO][MAIN][ERROR] ${errorMsg}`);
      return { success: false, error: errorMsg, log: errorMsg };
    }

    const pythonScriptPath = getPythonScriptPath('map_directory.py');

    // Validar que el script existe
    if (!fs.existsSync(pythonScriptPath)) {
      const errorMsg = `Script de Python no encontrado: ${pythonScriptPath}`;
      console.error(`[MAPEO][MAIN][ERROR] ${errorMsg}`);
      return { success: false, error: errorMsg, log: errorMsg };
    }

    console.log(`[MAPEO][MAIN] Python path: ${pythonPath}`);
    console.log(`[MAPEO][MAIN] Script path: ${pythonScriptPath}`);
    console.log(`[MAPEO][MAIN] Ejecutando: ${pythonPath} "${pythonScriptPath}" "${directoryPath}"`);

    // 📦864 — Fase 1 del plan de mapeo: el stdout venía SIN maxBuffer, así que Node
    // cortaba la salida en 1 MiB (el default) y `JSON.parse(stdout)` revienta DESPUÉS
    // de escanear todo (~2,98 MB de JSON en el directorio real). Con 64 MB el JSON
    // completo entra holgado; el timeout evita que un escaneo colgado quede para
    // siempre (30 min: cubre el escaneo actual de ~13 min con SHA-256, que la Fase 2
    // va a eliminar).
    const promesaMapeo = execFilePromise(pythonPath, [pythonScriptPath, directoryPath], {
      cwd: path.dirname(pythonScriptPath),
      env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
      maxBuffer: 64 * 1024 * 1024,
      timeout: 30 * 60 * 1000
    });

    // 📦867 (Fase 4) — stderr en vivo. Se leen las líneas `[PROGRESO] archivos=N carpetas=N`
    // que escribe map_directory.py y se reenvían a la ventana, para que el overlay deje de
    // mostrar una estimación fija mientras el proceso lleva 760 s. stderr SEGUYENTE
    // acumulándose aparte (execFile lo entrega en su callback y vuelve en `log:` más
    // abajo): este listener solo lo escucha en paralelo, no lo consume ni lo reemplaza.
    let restoProgreso = '';
    if (promesaMapeo.child && promesaMapeo.child.stderr) {
      promesaMapeo.child.stderr.on('data', (chunk) => {
        restoProgreso += chunk.toString('utf8');
        const lineas = restoProgreso.split('\n');
        restoProgreso = lineas.pop(); // el resto, que todavía no cerró con salto
        for (const linea of lineas) {
          const coincidencia = linea.match(/^\[PROGRESO\] archivos=(\d+) carpetas=(\d+)\s*$/);
          if (!coincidencia) continue;
          // La ventana pudo cerrarse mientras escaneaba: mandar ahí revienta el proceso.
          if (event.sender.isDestroyed()) return;
          event.sender.send('mapeo-progreso', {
            archivos: parseInt(coincidencia[1], 10),
            carpetas: parseInt(coincidencia[2], 10)
          });
        }
      });
    }

    const { stdout, stderr } = await promesaMapeo;

    console.log(`[MAPEO][MAIN] stdout recibido (${stdout.length} bytes)`);
    console.log(`[MAPEO][MAIN] stderr: ${stderr || '(vacío)'}`);
    
    // Parsear el JSON de salida
    let structure;
    try {
      structure = JSON.parse(stdout);
      console.log(`[MAPEO][MAIN] JSON parseado exitosamente`);
      console.log(`[MAPEO][MAIN] Estructura keys: ${Object.keys(structure).join(', ')}`);
      console.log(`[MAPEO][MAIN] structure.structure existe: ${!!structure.structure}`);
      
      if (structure.structure) {
        console.log(`[MAPEO][MAIN] structure.structure keys: ${Object.keys(structure.structure).join(', ')}`);
        console.log(`[MAPEO][MAIN] Total archivos: ${structure.total_files}`);
        console.log(`[MAPEO][MAIN] Total carpetas: ${structure.total_folders}`);
      }
    } catch (parseError) {
      console.error(`[MAPEO][MAIN][ERROR] Error parseando JSON:`, parseError);
      console.error(`[MAPEO][MAIN][ERROR] stdout raw (primeros 500 chars):`, stdout.substring(0, 500));
      throw new Error(`Error parseando JSON: ${parseError.message}`);
    }

    console.log('[MAPEO][MAIN] Mapeo completado exitosamente');
    console.log('========================================');

    return { 
      success: true, 
      structure: structure, 
      log: stderr || 'Mapeo completado sin errores.' 
    };
  } catch (error) {
    console.error('========================================');
    console.error('[MAPEO][MAIN][ERROR] Error mapping directory:', error);
    console.error('[MAPEO][MAIN][ERROR] Stack:', error.stack);
    console.error('========================================');
    throw error;
  }
});

// Manejar lectura de contenido de directorio
ipcMain.handle('read-directory', async (event, directoryPath) => {
  try {
    if (directoryPath === 'DRIVES') {
      const { execSync } = require('child_process');
      const output = execSync('wmic logicaldisk get name,description', { encoding: 'utf8' });
      const folders = [];
      const lines = output.trim().split('\n').slice(1);
      for (const line of lines) {
        const match = line.trim().match(/^(.+?)\s+([A-Za-z]:)$/);
        if (match) {
          const description = match[1].trim();
          const driveLetter = match[2].trim();
          folders.push({
            name: `${driveLetter}  ${description}`,
            path: driveLetter + '\\',
            isDrive: true,
          });
        }
      }
      folders.sort((a, b) => a.path.localeCompare(b.path));
      console.log('Drives listed successfully');
      return { success: true, path: 'DRIVES', files: [], folders: folders };
    }

    if (!directoryPath || directoryPath.trim() === '') {
      directoryPath = app.getPath('home');
    }
    console.log('Reading directory:', directoryPath);
    const items = await fsp.readdir(directoryPath, { withFileTypes: true });

    const files = [];
    const folders = [];
    for (const item of items) {
      try {
        const itemPath = path.join(directoryPath, item.name);
        if (item.isDirectory()) {
          folders.push({
            name: item.name,
            path: itemPath,
          });
} else {
const stats = await fsp.stat(itemPath);
if (!item.name.startsWith('~$')) {
files.push({
name: item.name,
path: itemPath,
size: stats.size,
modified: stats.mtime,
extension: path.extname(item.name).substring(1)
});
}
}
      } catch (itemError) {
        if (itemError.code === 'EPERM' || itemError.code === 'EACCES' || itemError.code === 'ENOENT') continue;
        throw itemError;
      }
    }

    console.log('Directory read successfully');
    return { success: true, path: directoryPath, files: files, folders: folders };
  } catch (error) {
    console.error('Error reading directory:', error);
    return { success: false, error: error.message };
  }
});

// Manejar construcción de ruta de archivo
ipcMain.handle('get-file-path', async (event, { directory, fileName }) => {
  try {
    // Validar entradas
    if (!directory || !fileName) {
      throw new Error('Directorio o nombre de archivo no proporcionados');
    }

    // Construir la ruta
    const filePath = path.join(directory, fileName);
    console.log('[MAIN] Construyendo ruta de archivo:', filePath);

    // Verificar si existe (opcional, pero útil)
    if (fs.existsSync(filePath)) {
      return { success: true, path: filePath, exists: true };
    } else {
      console.warn('[MAIN] El archivo construido no existe:', filePath);
      return { success: true, path: filePath, exists: false };
    }
  } catch (error) {
    console.error('[MAIN] Error en get-file-path:', error);
    return { success: false, error: error.message };
  }
});

// Manejar apertura de archivo o carpeta
ipcMain.handle('open-path', async (event, pathToOpen) => {
  try {
    console.log('Opening path:', pathToOpen);
    await shell.openPath(pathToOpen);
    console.log('Path opened successfully');
    return { success: true };
  } catch (error) {
    console.error('Error opening path:', error);
    return { success: false, error: error.message };
  }
});

// Mostrar archivo en su carpeta (Explorer/Finder) — para botón "Visualizar investigación"
ipcMain.handle('show-item-in-folder', async (event, filePath) => {
  try {
    if (!filePath || typeof filePath !== 'string') {
      return { success: false, error: 'Ruta de archivo inválida' };
    }
    const fs = require('fs');
    if (!fs.existsSync(filePath)) {
      return { success: false, error: 'El archivo no existe: ' + filePath };
    }
    shell.showItemInFolder(filePath);
    return { success: true };
  } catch (error) {
    console.error('Error en show-item-in-folder:', error);
    return { success: false, error: error.message };
  }
});

// Manejar lectura de archivo Excel como buffer
ipcMain.handle('read-excel-file', async (event, filePath) => {
  try {
    sendLog(`[MAIN] Leyendo archivo Excel desde: ${filePath}`, 'INFO');

    // Verificar que la ruta del archivo exista
    await fsp.access(filePath);

    // Leer el archivo como un buffer
    const buffer = await fsp.readFile(filePath);

    sendLog(`[MAIN] Archivo leído exitosamente. Tamaño del buffer: ${buffer.length} bytes`, 'INFO');

    return { success: true, data: buffer };
  } catch (error) {
    sendLog(`[MAIN] Error al leer el archivo Excel: ${error.message}`, 'ERROR');
    return { success: false, error: error.message };
  }
});

// --- Manejadores para funcionalidad Excel ---

// Handler para procesar datos del archivo Excel del plan de trabajo
ipcMain.handle('process-excel-data', async (event, { buffer, company, period }) => {
  try {
    sendLog(`[MAIN] Procesando datos del archivo Excel para la empresa: ${company} y periodo: ${period}`, 'INFO');

    if (!buffer || buffer.length === 0) {
      throw new Error('No se proporcionó un buffer de archivo Excel válido');
    }

    let XLSX;
    try {
      XLSX = require('xlsx');
    } catch (e) {
      return { success: false, error: { code: 'XLSX_NOT_AVAILABLE', message: 'xlsx module not available: ' + e.message } };
    }
    if (!XLSX) {
      return { success: false, error: { code: 'XLSX_NOT_AVAILABLE', message: 'xlsx module not available' } };
    }
    const workbook = XLSX.read(buffer, { type: 'buffer' });

    // --- LÓGICA MEJORADA: BUSCAR LA HOJA CORRECTA ---
    let worksheet = null;
    let targetSheetName = "";

    // 1. Prioridad: Hojas con nombres específicos que incluyan el año
    const priorityNames = ['PLAN DE TRABAJO', 'CRONOGRAMA', 'MATRIZ', 'ACTIVIDADES', 'PLAN ANUAL', 'PROGRAMA'];
    for (const sheetName of workbook.SheetNames) {
        const normalizedName = sheetName.toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        if (priorityNames.some(p => normalizedName.includes(p))) {
            if (normalizedName.includes(period.toString())) {
                targetSheetName = sheetName;
                break;
            }
            if (!targetSheetName) targetSheetName = sheetName;
        }
    }

    // 2. Si no hay por nombre, buscamos la hoja que tenga más meses en las cabeceras
    if (!targetSheetName) {
        let maxMatches = 0;
        for (const sheetName of workbook.SheetNames) {
            const ws = workbook.Sheets[sheetName];
            const data = XLSX.utils.sheet_to_json(ws, { header: 1, range: 0, defval: "" });
            let currentMatches = 0;
            for (let i = 0; i < Math.min(15, data.length); i++) {
                const row = data[i];
                if (!Array.isArray(row)) continue;
                const rowStr = row.join(' ').toLowerCase();
                if (['ene', 'feb', 'mar', 'abr', 'may', 'jun'].every(m => rowStr.includes(m))) {
                    currentMatches = 10;
                    break;
                }
            }
            if (currentMatches > maxMatches) {
                maxMatches = currentMatches;
                targetSheetName = sheetName;
            }
        }
    }

    // Fallback final: Primera hoja
    if (!targetSheetName) targetSheetName = workbook.SheetNames[0];

    worksheet = workbook.Sheets[targetSheetName];
    sendLog(`[MAIN] Hoja seleccionada para procesamiento: "${targetSheetName}"`, 'INFO');

    // Leer como matriz de arrays
    const rawData = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: "" });

    sendLog(`[MAIN] Datos crudos extraídos de "${targetSheetName}": ${rawData.length} filas`, 'INFO');

    // --- DEBUG: IMPRIMIR LAS PRIMERAS 15 FILAS PARA VER LA ESTRUCTURA ---
    sendLog(`[MAIN][DEBUG] --- INICIO ESTRUCTURA DEL ARCHIVO (Primeras 15 filas) ---`, 'DEBUG');
    for (let i = 0; i < Math.min(15, rawData.length); i++) {
        sendLog(`[MAIN][DEBUG] Fila ${i}: ${JSON.stringify(rawData[i])}`, 'DEBUG');
    }
    sendLog(`[MAIN][DEBUG] --- FIN ESTRUCTURA DEL ARCHIVO ---`, 'DEBUG');

    // --- 1. BUSCAR LA FILA DE ENCABEZADOS (Formato GI-FO-045) ---
    // Encabezados esperados: N°, ACTIVIDADES, RESPONSABLE, ENE, FEB, MAR, ABR, MAY, JUN, JUL, AGO, SEP, OCT, NOV, DIC, % AVANCE, ESTADO, OBSERVACIONES
    let headerRowIndex = -1;
    let columnMap = {};

    const normalize = (str) => {
        if (!str) return "";
        return str.toString().toLowerCase().trim()
            .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    };

    // Buscar en las primeras 15 filas la fila de encabezados
    for (let i = 0; i < Math.min(15, rawData.length); i++) {
        const row = rawData[i];
        if (!Array.isArray(row)) continue;

        // Contar coincidencias de meses (al menos 6 para confirmar)
        let monthCount = 0;
        let hasActividades = false;
        let hasResponsable = false;

        row.forEach(cell => {
            const val = normalize(cell);
            if (['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'set', 'oct', 'nov', 'dic'].includes(val)) {
                monthCount++;
            }
            if (val.includes('actividad') || val.includes('actividades')) {
                hasActividades = true;
            }
            if (val.includes('responsable')) {
                hasResponsable = true;
            }
        });

        // Criterio: al menos 6 meses Y (actividades O responsable)
        if (monthCount >= 6 && (hasActividades || hasResponsable)) {
            headerRowIndex = i;
            sendLog(`[MAIN] Encabezados encontrados en la fila ${i + 1} (índice 0-based)`, 'INFO');

            // Mapear índices de columnas
            row.forEach((cell, colIndex) => {
                const val = normalize(cell);
                
                // Columna N° (índice de actividad)
                if (val === 'n°' || val === 'n' || val === '#' || val === 'numero' || val === 'número') {
                    columnMap['numero'] = colIndex;
                }
                // Columna ACTIVIDADES
                else if (val.includes('actividad') || val.includes('actividades')) {
                    columnMap['actividad'] = colIndex;
                }
                // Columna RESPONSABLE
                else if (val.includes('responsable')) {
                    columnMap['responsable'] = colIndex;
                }
                // Meses
                else if (val === 'ene' || val === 'enero') columnMap['enero'] = colIndex;
                else if (val === 'feb' || val === 'febrero') columnMap['febrero'] = colIndex;
                else if (val === 'mar' || val === 'marzo') columnMap['marzo'] = colIndex;
                else if (val === 'abr' || val === 'abril') columnMap['abril'] = colIndex;
                else if (val === 'may' || val === 'mayo') columnMap['mayo'] = colIndex;
                else if (val === 'jun' || val === 'junio') columnMap['junio'] = colIndex;
                else if (val === 'jul' || val === 'julio') columnMap['julio'] = colIndex;
                else if (val === 'ago' || val === 'agosto') columnMap['agosto'] = colIndex;
                else if (val === 'sep' || val === 'set' || val === 'septiembre') columnMap['septiembre'] = colIndex;
                else if (val === 'oct' || val === 'octubre') columnMap['octubre'] = colIndex;
                else if (val === 'nov' || val === 'noviembre') columnMap['noviembre'] = colIndex;
                else if (val === 'dic' || val === 'diciembre') columnMap['diciembre'] = colIndex;
                // Columnas adicionales
                else if (val.includes('observacion') || val.includes('seguimiento')) columnMap['observaciones'] = colIndex;
                else if (val.includes('avance') || val.includes('%')) columnMap['avance'] = colIndex;
                else if (val.includes('estado')) columnMap['estado'] = colIndex;
            });
            break;
        }
    }

    // Fallback si no se encontraron encabezados
    if (headerRowIndex === -1) {
        sendLog(`[MAIN][WARN] No se encontró fila de encabezados clara. Usando fallback estándar (formato GI-FO-045).`, 'WARN');
        headerRowIndex = 7; // Fila 8 en índice 0-based (formato típico)
        columnMap = {
            'numero': 0,
            'actividad': 1,
            'responsable': 2,
            'enero': 3, 'febrero': 4, 'marzo': 5, 'abril': 6,
            'mayo': 7, 'junio': 8, 'julio': 9, 'agosto': 10,
            'septiembre': 11, 'octubre': 12, 'noviembre': 13, 'diciembre': 14,
            'avance': 15,
            'estado': 16,
            'observaciones': 17
        };
    }

    sendLog(`[MAIN] Mapeo de columnas: ${JSON.stringify(columnMap)}`, 'INFO');

    // --- 2. PROCESAR FILAS DE DATOS ---
    const processedData = {};
    
    // Palabras clave para identificar niveles según estructura GI-FO-045
    // Nivel 1: Títulos mayores (ej: "MEDICINA PREVENTIVA Y DEL TRABAJO")
    const nivel1Keywords = [
        'MEDICINA PREVENTIVA', 'SEGURIDAD INDUSTRIAL', 'HIGIENE INDUSTRIAL', 
        'SALUD PÚBLICA', 'BIENESTAR', 'VERIFICACION', 'VERIFICACIÓN',
        'GESTIÓN DEL PLAN', 'SST', 'SG-SST', 'INTEGRAL'
    ];
    
    // Nivel 2: Títulos menores (ej: "SVE - Desorden Musculo Esquelético")
    const nivel2Keywords = [
        'SVE', 'DESORDEN', 'MUSCULO', 'ESQUELÉTICO', 'ERGONOMÍA',
        'ENFERMEDAD', 'SALUD MENTAL', 'ESTRÉS', 'RIESGO', 'BIOMECÁNICO',
        'OSTEOMUSCULAR', 'DISCAPACIDAD', 'REHABILITACIÓN'
    ];
    
    // Nivel 3: Títulos hijos / Fases PHVA (ej: "Planear", "Hacer")
    const nivel3Keywords = ['PLANEAR', 'HACER', 'VERIFICAR', 'ACTUAR', 'PHVA'];

    for (let year = 2024; year <= 2026; year++) {
      processedData[year] = [];
      
      if (year == period) {
        for (let i = headerRowIndex + 1; i < rawData.length; i++) {
            const row = rawData[i];
            
      // Obtener nombre de la actividad (columna B, índice 1)
      let actividadRaw = row[columnMap['actividad']];
      // Handle hyperlink objects: {text, hyperlink} or rich text arrays
      if (typeof actividadRaw === 'object' && actividadRaw !== null) {
        if (actividadRaw.text) {
          actividadRaw = actividadRaw.text;
        } else if (Array.isArray(actividadRaw.richText)) {
          actividadRaw = actividadRaw.richText.map(r => r.text || '').join('');
        } else {
          actividadRaw = String(actividadRaw);
        }
      }
      let actividad = String(actividadRaw || '').trim();

      // Obtener responsable (columna C, índice 2)
      let responsableRaw = row[columnMap['responsable']];
      if (typeof responsableRaw === 'object' && responsableRaw !== null) {
        if (responsableRaw.text) {
          responsableRaw = responsableRaw.text;
        } else {
          responsableRaw = String(responsableRaw);
        }
      }
      let responsable = String(responsableRaw || '').trim();

      // Detect corrupted rows from B:C merge on activity rows.
      // Two scenarios depending on which cell was the merge master:
      //   Scenario A (2025 file): merge master = B (activity name)
      //     → SheetJS reads B=activity name, C="" (empty)
      //     → Activity name is preserved, but responsable is lost
      //   Scenario B (2026 file): merge master = C (responsable)
      //     → SheetJS reads B="Profesional SST", C="" (empty)
      //     → Activity name is overwritten, responsable appears in B
      const colACheck = String(row[columnMap['numero'] || 0] || '').trim();
      const isActivityRow = colACheck !== '' && !isNaN(parseFloat(colACheck.replace(',', '.')));
      const knownResponsables = ['Profesional SST', 'Auxiliar SST', 'Coordinador SST', 'ARL', 'Responsable SST'];
      const bIsResponsable = knownResponsables.some(rv => actividad === rv);

      if (isActivityRow && bIsResponsable && !responsable) {
        // Scenario B: Column B shows the responsable value, C is empty
        // The real activity name is lost — move B to responsable, mark for repair
        responsable = actividad;
        actividad = '';
        sendLog(`[MAIN][WARN] Fila ${i + 1}: Columna B contiene responsable "${responsable}" (merge B:C master=C) — actividad perdida, requiere reparación`, 'WARN');
      } else if (isActivityRow && !responsable && actividad.length > 2) {
        // Scenario A: Column C is empty on an activity row, B has the correct activity name
        // The responsable is lost — default to 'Profesional SST'
        responsable = 'Profesional SST';
        sendLog(`[MAIN][WARN] Fila ${i + 1}: Columna C vacía en fila de actividad (merge B:C master=B) - responsable default a "Profesional SST"`, 'WARN');
      }
            
            // Saltar filas vacías o de totales
            if (!actividad || actividad.length < 2) continue;
            if (actividad.toLowerCase().includes('total') || 
                actividad.toLowerCase().includes('velocímetro') ||
                actividad.toLowerCase().includes('velocimetro')) continue;

            // Determinar nivel jerárquico según estructura GI-FO-045
            let level = 4;
            let type = 'activity';
            const normalizedAct = actividad.toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
            
            // Obtener valor de columna A (índice de nivel: T1, T2, T3 o número)
            const colA = String(row[columnMap['numero'] || 0] || '').trim();
            const normalizedColA = colA.toUpperCase().trim();
            
            // PRIORIDAD 1: Si ColA es un número, es actividad (Nivel 4)
            // Esto previene que actividades con keywords en el nombre se clasifiquen mal
            if (colA !== '' && colA !== 'undefined' && !isNaN(parseFloat(colA.replace(',', '.')))) {
                level = 4;
                type = 'activity';
            }
            // PRIORIDAD 2: Verificar marcadores T1, T2, T3
            else if (normalizedColA === 'T1') {
                level = 1;
                type = 'header';
            }
            else if (normalizedColA === 'T2') {
                level = 2;
                type = 'header';
            }
            else if (normalizedColA === 'T3') {
                level = 3;
                type = 'subtitle';
            }
            // PRIORIDAD 3: Fallback a keywords solo si no hay marcador ni número
            else if (nivel1Keywords.some(k => normalizedAct.includes(k))) {
                level = 1;
                type = 'header';
            }
            else if (nivel2Keywords.some(k => normalizedAct.includes(k))) {
                level = 2;
                type = 'header';
            }
            else if (nivel3Keywords.some(k => normalizedAct === k || normalizedAct.startsWith(k))) {
                level = 3;
                type = 'subtitle';
            }
            // Fallback por defecto
            else {
                level = 2;
                type = 'header';
            }

            // DEBUG: Log para verificar detección de niveles
            sendLog(`[DEBUG] Fila ${i}: Actividad="${actividad.substring(0, 50)}...", ColA="${colA}", Nivel Detectado=${level}, Tipo=${type}`, 'DEBUG');

            // Extraer meses (C = ejecutado, P = programado)
            const months = [
                row[columnMap['enero']] || '',
                row[columnMap['febrero']] || '',
                row[columnMap['marzo']] || '',
                row[columnMap['abril']] || '',
                row[columnMap['mayo']] || '',
                row[columnMap['junio']] || '',
                row[columnMap['julio']] || '',
                row[columnMap['agosto']] || '',
                row[columnMap['septiembre']] || '',
                row[columnMap['octubre']] || '',
                row[columnMap['noviembre']] || '',
                row[columnMap['diciembre']] || ''
            ];

		processedData[year].push({
					id: processedData[year].length + 1,
					rowIndex: i + 1,
					name: actividad,
					level: level,
					type: type,
					expanded: true,
      responsible: responsable || 'Profesional SST',
					months: months,
					observations: row[columnMap['observaciones']] || '',
					avance: row[columnMap['avance']] || '',
					estado: row[columnMap['estado']] || ''
				});
        }
      }
    }

    sendLog(`[MAIN] Datos procesados exitosamente de la hoja "${targetSheetName}". Total actividades: ${processedData[period]?.length || 0}`, 'INFO');
    return { success: true, data: processedData };
  } catch (error) {
    sendLog(`[MAIN] Error al procesar datos del Excel: ${error.message}`, 'ERROR');
    return { success: false, error: error.message, data: null };
  }
});

// ============================================================================
// 📦1166 · El plan del cliente es .xls (BIFF8) y el que escribe es ExcelJS,
// que solo entiende .xlsx. La decisión del owner: NO se convierte el archivo
// del cliente (convertir deforma el documento oficial); se trabaja sobre una
// COPIA .xlsx en la misma carpeta y el .xls original queda intacto.
//
// La copia se VERIFICA celda a celda contra el original antes de usarla: si un
// solo valor o una sola fórmula se pierde, no se guarda nada y se avisa.
// Medido con el plan real (GI-FO-045 ... 2025 SST.xls): 900 celdas con dato,
// 0 diferencias de valor, 0 de fórmula y los 21 merges intactos; lo único que
// no viaja es el FORMATO (fuentes, rellenos y bordes), que SheetJS no escribe.
// ============================================================================

// La copia vive al lado del original y con el mismo nombre en .xlsx
function rutaCopiaXlsxPlan(ruta) {
  return String(ruta || '').replace(/\.xls$/i, '.xlsx');
}

// Solo las celdas CON contenido: una celda vacía no es un dato
function celdasConDatoDePlan(hoja) {
  const out = {};
  Object.keys(hoja || {}).forEach(function (k) {
    if (k.charAt(0) === '!') return;
    const c = hoja[k];
    const vacio = (c.v === undefined || c.v === null || c.v === '');
    if (vacio && !c.f) return;
    out[k] = c;
  });
  return out;
}

function mismoValorPlan(a, b) {
  if (a === b) return true;
  const av = (a === undefined || a === null) ? '' : a;
  const bv = (b === undefined || b === null) ? '' : b;
  if (av === '' && bv === '') return true;
  return String(av) === String(bv);
}

// Compara la copia contra el .xls original: mismo valor, misma fórmula,
// mismos merges y mismas hojas.
function verificarCopiaPlan(origenPath, copiaPath) {
  const res = { ok: false, celdas: 0, valoresDistintos: 0, formulasDistintas: 0, mergesDistintos: 0, hojas: 0, diferencias: [] };
  if (!xlsx) {
    res.diferencias.push('El módulo de Excel no está disponible en esta instalación');
    return res;
  }
  let wbO, wbC;
  try {
    wbO = xlsx.readFile(origenPath, { cellFormula: true, cellStyles: true, cellNF: true });
    wbC = xlsx.readFile(copiaPath, { cellFormula: true, cellStyles: true, cellNF: true });
  } catch (e) {
    res.diferencias.push('No se pudieron leer los dos archivos: ' + e.message);
    return res;
  }
  const hojasO = wbO.SheetNames || [];
  const hojasC = wbC.SheetNames || [];
  res.hojas = hojasO.length;
  if (hojasO.join('|') !== hojasC.join('|')) {
    res.diferencias.push('La copia no tiene las mismas hojas que el original');
    return res;
  }
  hojasO.forEach(function (nombre) {
    const cO = celdasConDatoDePlan(wbO.Sheets[nombre]);
    const cC = celdasConDatoDePlan(wbC.Sheets[nombre]);
    Object.keys(cO).forEach(function (k) {
      res.celdas++;
      if (!cC[k]) {
        res.valoresDistintos++;
        if (res.diferencias.length < 8) res.diferencias.push('Falta el dato de ' + nombre + '!' + k);
        return;
      }
      if (!mismoValorPlan(cO[k].v, cC[k].v)) {
        res.valoresDistintos++;
        if (res.diferencias.length < 8) res.diferencias.push('Cambió el valor de ' + nombre + '!' + k);
      }
      if (String(cO[k].f || '') !== String(cC[k].f || '')) {
        res.formulasDistintas++;
        if (res.diferencias.length < 8) res.diferencias.push('Cambió la fórmula de ' + nombre + '!' + k);
      }
    });
    const mO = (wbO.Sheets[nombre]['!merges'] || []).map(function (m) { return xlsx.utils.encode_range(m); }).sort().join(',');
    const mC = (wbC.Sheets[nombre]['!merges'] || []).map(function (m) { return xlsx.utils.encode_range(m); }).sort().join(',');
    if (mO !== mC) {
      res.mergesDistintos++;
      if (res.diferencias.length < 8) res.diferencias.push('Cambiaron las celdas combinadas de la hoja ' + nombre);
    }
  });
  res.ok = res.valoresDistintos === 0 && res.formulasDistintas === 0 && res.mergesDistintos === 0;
  return res;
}

// Crea la copia .xlsx y la verifica. Si la verificación falla, la copia se
// borra: no queda un archivo a medias.
function convertirPlanXlsACopia(origenPath, copiaPath) {
  if (!xlsx) throw new Error('El módulo de Excel no está disponible en esta instalación');
  const wb = xlsx.readFile(origenPath, { cellFormula: true, cellStyles: true, cellNF: true });
  xlsx.writeFile(wb, copiaPath, { bookType: 'xlsx', compression: true });
  const v = verificarCopiaPlan(origenPath, copiaPath);
  if (!v.ok) {
    try { fs.unlinkSync(copiaPath); } catch (e) { /* nada que borrar */ }
    v.copiaBorrada = true;
  }
  return v;
}

// 📦1166 · Cuando están los dos archivos (el .xls del cliente y la copia .xlsx
// en la que la app trabaja), se lee SIEMPRE la COPIA: es la que tiene los
// cambios guardados. Sin esto, la app podía mostrar el .xls viejo.
function elegirArchivoPlan(lista, anio) {
  const candidatos = (lista || []).filter(function (f) {
    return f.toUpperCase().includes('PLAN DE TRABAJO ANUAL') &&
      f.includes(String(anio)) &&
      (f.toLowerCase().endsWith('.xlsx') || f.toLowerCase().endsWith('.xls')) &&
      !f.startsWith('~$');
  });
  return candidatos.find(function (f) { return f.toLowerCase().endsWith('.xlsx'); }) || candidatos[0] || null;
}

// 📦1183 · El Informe Gerencial del Plan de Trabajo.
// El renderer manda el resumen YA CALCULADO (el módulo de la vista es el único
// que tiene el dato); este handler solo lo arma en PDF y le pregunta al usuario
// dónde guardarlo. Un PDF que calcula por su cuenta puede mentir.
ipcMain.handle('generar-informe-gerencial-pdf', async (event, payload) => {
  try {
    const datos = (payload && payload.datos) ? payload.datos : (payload || {});
    const bytes = await construirInformePdf(datos);
    const nombreSugerido = 'Informe Gerencial - Plan de Trabajo ' + (datos.anio || '') + '.pdf';
    const ventana = BrowserWindow.fromWebContents(event.sender);
    const { canceled, filePath } = await dialog.showSaveDialog(ventana || undefined, {
      title: 'Guardar el Informe Gerencial',
      defaultPath: nombreSugerido,
      filters: [{ name: 'PDF', extensions: ['pdf'] }]
    });
    if (canceled || !filePath) {
      return { success: false, error: 'Guardado cancelado por el usuario.' };
    }
    fs.writeFileSync(filePath, bytes);
    sendLog(`[INFORME][MAIN] Informe gerencial guardado en ${filePath}`, 'INFO');
    return {
      success: true,
      data: {
        path: filePath,
        nombre: path.basename(filePath),
        bytes: bytes.length
      }
    };
  } catch (error) {
    console.error('[INFORME][MAIN] Error generando el informe:', error);
    sendLog(`[INFORME][MAIN] Error: ${error.message}`, 'ERROR');
    return { success: false, error: error.message || 'Error desconocido generando el informe' };
  }
});

// Handler para actualizar estados P/C en el Plan de Trabajo
// Usa ExcelJS para preservar la estructura y formato original del archivo
// Similar a update-capacitaciones-excel pero solo actualiza columnas específicas
ipcMain.handle('update-plan-trabajo-excel', async (event, { filePath, periodsData, period }) => {
  try {
    sendLog(`[UPDATE-PLAN][MAIN] === INICIO ACTUALIZACIÓN PLAN DE TRABAJO ===`, 'INFO');
    sendLog(`[UPDATE-PLAN][MAIN] Archivo: ${filePath}`, 'INFO');
    sendLog(`[UPDATE-PLAN][MAIN] Período: ${period}`, 'INFO');
    sendLog(`[UPDATE-PLAN][DEBUG] periodsData keys: ${Object.keys(periodsData).join(', ')}`, 'DEBUG');

    const data = periodsData[period];
    sendLog(`[UPDATE-PLAN][DEBUG] data para período ${period}: ${data ? data.length : 'undefined'} actividades`, 'DEBUG');

    if (!data || !Array.isArray(data)) {
      sendLog(`[UPDATE-PLAN][ERROR] No hay datos para el período ${period}`, 'ERROR');
      return { success: false, error: 'No hay datos para el período especificado' };
    }

    // Validar que el archivo existe
    try {
      await fsp.access(filePath);
    } catch (accessError) {
      sendLog(`[UPDATE-PLAN][ERROR] Archivo no encontrado: ${filePath}`, 'ERROR');
      return { success: false, error: 'Archivo no encontrado' };
    }

    // 📦1166 · El plan del cliente es .xls y el que escribe es ExcelJS, que solo
    // entiende .xlsx. Antes se rechazaba el archivo y el cambio se perdía.
    // Ahora: se trabaja sobre una COPIA .xlsx en la misma carpeta y el .xls
    // original queda intacto. La copia se verifica celda a celda contra el
    // original antes de usarla; si no conserva los datos, no se guarda nada.
    const extPlan = path.extname(String(filePath || '')).toLowerCase();
    let archivoAGuardar = filePath;
    let copiaCreada = false;
    let verificacionCopia = null;
    if (extPlan === '.xls') {
      const rutaCopia = rutaCopiaXlsxPlan(filePath);
      if (fs.existsSync(rutaCopia)) {
        sendLog('[UPDATE-PLAN][INFO] La copia .xlsx del plan ya existe: ' + rutaCopia, 'INFO');
      } else {
        sendLog('[UPDATE-PLAN][INFO] Se crea la copia .xlsx del plan: ' + rutaCopia, 'INFO');
        try {
          verificacionCopia = convertirPlanXlsACopia(filePath, rutaCopia);
        } catch (e) {
          sendLog('[UPDATE-PLAN][ERROR] No se pudo crear la copia .xlsx: ' + e.message, 'ERROR');
          return { success: false, error: 'No se pudo crear la copia .xlsx del plan: ' + e.message + '. El archivo original no se modificó.' };
        }
        if (!verificacionCopia.ok) {
          sendLog('[UPDATE-PLAN][ERROR] La copia no conservó todos los datos del plan', 'ERROR');
          return {
            success: false,
            error: 'La copia .xlsx del plan no conservó todos los datos (' + (verificacionCopia.diferencias[0] || 'la verificación falló') + '). El archivo original no se modificó.'
          };
        }
        copiaCreada = true;
        sendLog('[UPDATE-PLAN][INFO] Copia verificada: ' + verificacionCopia.celdas + ' celdas con dato, 0 diferencias', 'INFO');
      }
      archivoAGuardar = rutaCopia;
    } else if (extPlan !== '.xlsx') {
      sendLog('[UPDATE-PLAN][ERROR] Formato no soportado: ' + filePath, 'ERROR');
      return {
        success: false,
        error: 'Formato de archivo no soportado. El plan se guarda solo en archivos .xls o .xlsx. Este archivo es ' + path.basename(String(filePath)) + '.'
      };
    }

    // === USAR ExcelJS PARA PRESERVAR FORMATO ===
    const ExcelJS = require('exceljs');
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(archivoAGuardar);

    // === BUSCAR HOJA CORRECTA CON VALIDACIÓN ROBUSTA ===
    let worksheet = null;
    let sheetName = null;

    // Prioridad 1: Buscar por nombre exacto "PLAN DE TRABAJO ANUAL" (sin año)
    worksheet = workbook.getWorksheet('PLAN DE TRABAJO ANUAL');
    if (worksheet) {
      sheetName = worksheet.name;
      sendLog(`[UPDATE-PLAN][INFO] Hoja encontrada por nombre exacto: ${sheetName}`, 'INFO');
    }

    // Prioridad 2: Buscar por nombre con año (formato alternativo)
    if (!worksheet) {
      worksheet = workbook.getWorksheet(`PLAN DE TRABAJO ANUAL ${period}`);
      if (worksheet) {
        sheetName = worksheet.name;
        sendLog(`[UPDATE-PLAN][INFO] Hoja encontrada por nombre con año: ${sheetName}`, 'INFO');
      }
    }

    // Prioridad 3: Buscar por patrón que contenga "PLAN DE TRABAJO"
    if (!worksheet) {
      const foundByPattern = workbook.worksheets.find(ws =>
        ws && ws.name && ws.name.toUpperCase().includes('PLAN DE TRABAJO')
      );
      if (foundByPattern) {
        worksheet = foundByPattern;
        sheetName = worksheet.name;
        sendLog(`[UPDATE-PLAN][WARN] Hoja encontrada por patrón: ${sheetName}`, 'WARN');
      }
    }

    // Prioridad 4: Buscar hojas alternativas comunes
    if (!worksheet) {
      const alternativeNames = ['CRONOGRAMA', 'ACTIVIDADES', 'PLAN ANUAL', 'PROGRAMA'];
      for (const altName of alternativeNames) {
        const found = workbook.getWorksheet(altName);
        if (found) {
          worksheet = found;
          sheetName = found.name;
          sendLog(`[UPDATE-PLAN][WARN] Hoja encontrada por nombre alternativo: ${sheetName}`, 'WARN');
          break;
        }
      }
    }

    // Prioridad 5: Usar primera hoja disponible como fallback
    if (!worksheet && workbook.worksheets.length > 0) {
      worksheet = workbook.worksheets[0];
      sheetName = worksheet.name;
      sendLog(`[UPDATE-PLAN][WARN] Usando primera hoja disponible: ${sheetName}`, 'WARN');
    }

    // === VALIDACIÓN CRÍTICA: worksheet debe existir ===
    if (!worksheet) {
      sendLog(`[UPDATE-PLAN][ERROR] No se encontró ninguna hoja válida en el archivo`, 'ERROR');
      sendLog(`[UPDATE-PLAN][DEBUG] Hojas disponibles en el archivo: ${workbook.worksheets.map(ws => ws.name).join(', ')}`, 'DEBUG');
      return {
        success: false,
        error: 'No se encontró la hoja del Plan de Trabajo. Verifique que el archivo tenga una hoja llamada "PLAN DE TRABAJO ANUAL" o similar.'
      };
    }

    sendLog(`[UPDATE-PLAN][MAIN] Hoja seleccionada: "${sheetName}"`, 'INFO');
    sendLog(`[UPDATE-PLAN][MAIN] Filas totales en la hoja: ${worksheet.rowCount}`, 'INFO');

    // === CONFIGURACIÓN DE ESCRITURA ===
    // Encabezados están en fila 8, actividades empiezan en fila 9
    // Columnas: A=N°, B=ACTIVIDAD, C=RESPONSABLE, D-O=ENE-DIC, P=% AVANCE, Q=ESTADO, R=OBSERVACIONES
    const START_ROW = 9; // Fila 9 es donde empiezan las actividades (índice 1-based)

    // Filtrar solo actividades de nivel 4 (actividades reales, no headers ni subtítulos)
    const actividades = data.filter(item =>
      item &&
      item.type === 'activity' &&
      item.level === 4 &&
      item.name // Validar que tenga nombre
    );
    sendLog(`[UPDATE-PLAN][DEBUG] Actividades de nivel 4 a actualizar: ${actividades.length}`, 'DEBUG');

    // Contador de actualizaciones exitosas
    let updatedCount = 0;
    let notFoundCount = 0;

// === ACTUALIZAR FILA POR FILA (MATCHING DIRECTO POR rowIndex) ===
	// Detectar última fila ocupada para insertar nuevas actividades
	let lastUsedRow = START_ROW;
	for (let r = worksheet.rowCount; r >= START_ROW; r--) {
		const cellVal = worksheet.getRow(r).getCell(2).value;
		if (cellVal) { lastUsedRow = r; break; }
	}

// Recolectar rowIndex de actividades existentes para detectar eliminadas
const activeRowIndices = new Set();
actividades.forEach(a => {
  if (a.rowIndex && a.rowIndex >= START_ROW) activeRowIndices.add(a.rowIndex);
});

// ============================================================================
// FIX: Remove erroneous B:C merges on activity rows
// Some .xlsx files have horizontal B:C merges on activity rows (not just
// section headers). This causes column B (ACTIVIDAD) to display the
// column C (RESPONSABLE) value "Profesional SST", destroying the real
// activity name. We unmerge these before writing.
// ============================================================================
      if (worksheet.model && worksheet.model.merges) {
        const mergesToRemove = [];
        const unmergedActivityRows = [];
        const mergesToCheck = [...worksheet.model.merges];
        mergesToCheck.forEach(mergeRange => {
          const match = mergeRange.match(/^B(\d+):C(\d+)$/);
          if (match && match[1] === match[2]) {
            const row = parseInt(match[1]);
            if (row >= START_ROW) {
              const colA = worksheet.getRow(row).getCell(1).value;
              if (typeof colA === 'number') {
                mergesToRemove.push(mergeRange);
                unmergedActivityRows.push(row);
              }
            }
          }
        });

        if (mergesToRemove.length > 0) {
          sendLog(`[UPDATE-PLAN][FIX] Found ${mergesToRemove.length} erroneous B:C merges on activity rows, removing...`, 'INFO');
          mergesToRemove.forEach(mergeRange => {
            try {
              worksheet.unMergeCells(mergeRange);
              sendLog(`[UPDATE-PLAN][FIX] Removed erroneous merge: ${mergeRange}`, 'INFO');
            } catch(e) {
              sendLog(`[UPDATE-PLAN][WARN] Could not unmerge ${mergeRange}: ${e.message}`, 'WARN');
            }
          });

          // After unmerge, column C is null on those rows.
          // Restore responsable for rows not covered by the actividades loop below.
          for (const mergeRow of unmergedActivityRows) {
            if (!activeRowIndices.has(mergeRow)) {
              const row = worksheet.getRow(mergeRow);
              const currentC = row.getCell(3).value;
              if (!currentC) {
                row.getCell(3).value = 'Profesional SST';
                sendLog(`[UPDATE-PLAN][FIX] Fila ${mergeRow}: C restaurado a "Profesional SST" (post-unmerge, fila no en datos)`, 'INFO');
              }
            }
          }
        }
      }

actividades.forEach((actividad, index) => {
		if (!actividad || !actividad.name || !Array.isArray(actividad.months)) {
			sendLog(`[UPDATE-PLAN][WARN] Actividad ${index} sin estructura válida, saltando`, 'WARN');
			return;
		}

		let targetRow;
		let foundRowIndex;

		// rowIndex es el número de fila Excel (1-based). Fallback: usar id si es un número de fila válido (compat con datos cargados antes del fix)
		const effectiveRowIndex = actividad.rowIndex || (actividad.id >= START_ROW ? actividad.id : null);

		if (effectiveRowIndex && effectiveRowIndex >= START_ROW && effectiveRowIndex <= worksheet.rowCount) {
			// Actividad existente: usar rowIndex directamente
			targetRow = worksheet.getRow(effectiveRowIndex);
			foundRowIndex = effectiveRowIndex;

      const excelActividadRaw = targetRow.getCell(2).value;
      const excelActividad = (typeof excelActividadRaw === 'object' && excelActividadRaw !== null && excelActividadRaw.text)
        ? excelActividadRaw.text
        : excelActividadRaw;
      if (!excelActividad) {
        notFoundCount++;
        sendLog(`[UPDATE-PLAN][WARN] Fila ${actividad.rowIndex} vacía en columna B para: "${actividad.name.substring(0, 50)}"`, 'WARN');
        return;
      }

      sendLog(`[UPDATE-PLAN][DEBUG] Fila ${foundRowIndex}: Match directo por rowIndex`, 'DEBUG');
		} else {
			// Actividad nueva: insertar al final del worksheet
			lastUsedRow++;
			foundRowIndex = lastUsedRow;
			targetRow = worksheet.getRow(foundRowIndex);

			targetRow.getCell(1).value = actividad.name;
			targetRow.getCell(2).value = actividad.name;
			if (actividad.responsible) targetRow.getCell(3).value = actividad.responsible;

			// Actualizar rowIndex en el objeto original para futuras escrituras
			actividad.rowIndex = foundRowIndex;
			sendLog(`[UPDATE-PLAN][DEBUG] Nueva actividad insertada en fila ${foundRowIndex}: "${actividad.name.substring(0, 50)}"`, 'DEBUG');
		}

// === ACTUALIZAR COLUMNAS D-O (ENE-DIC) CON P/C ===
for (let idx = 0; idx < 12; idx++) {
const colIndex = idx + 4;
const valor = actividad.months[idx] || '';
targetRow.getCell(colIndex).value = valor;
}

    // === ACTUALIZAR RESPONSABLE (COLUMNA C) Y OBSERVACIONES (COLUMNA R) ===
    if (actividad.responsible !== undefined) {
      targetRow.getCell(3).value = actividad.responsible || null;
    }
    if (actividad.observations !== undefined && actividad.observations !== null) {
      targetRow.getCell(18).value = actividad.observations;
    }

        // ⚠️ NO actualizar columna P (% AVANCE) ni Q (ESTADO)
		// El archivo Excel original tiene fórmulas compartidas en estas columnas
		// que ExcelJS no puede preservar. Las fórmulas originales calcularán
		// automáticamente los valores basándose en las columnas D-O (meses).

		updatedCount++;
		const completadas = actividad.months.filter(m => m === 'C').length;
		const programadas = actividad.months.filter(m => m === 'P').length;
		sendLog(`[UPDATE-PLAN][DEBUG] Fila ${foundRowIndex}: Actualizado - ${completadas}C/${programadas}P`, 'DEBUG');
	});

	// === LIMPIAR FILAS DE ACTIVIDADES ELIMINADAS ===
	// Recorrer filas de datos y limpiar las que ya no están en actividades
	const allLevel4Rows = [];
	for (let r = START_ROW; r <= lastUsedRow; r++) {
		const row = worksheet.getRow(r);
		const colA = row.getCell(1).value;
		const colB = row.getCell(2).value;
		if (colB && !isNaN(parseFloat(String(colA || '').replace(',', '.')))) {
			allLevel4Rows.push(r);
		}
	}

	let deletedCount = 0;
	for (const rowNum of allLevel4Rows) {
		if (!activeRowIndices.has(rowNum)) {
			const row = worksheet.getRow(rowNum);
			for (let c = 1; c <= 18; c++) {
				row.getCell(c).value = null;
			}
			deletedCount++;
			sendLog(`[UPDATE-PLAN][DEBUG] Fila ${rowNum}: Actividad eliminada, celdas limpiadas`, 'DEBUG');
		}
	}

	sendLog(`[UPDATE-PLAN][MAIN] === RESUMEN DE ACTUALIZACIÓN ===`, 'INFO');
	sendLog(`[UPDATE-PLAN][MAIN] Total actividades procesadas: ${actividades.length}`, 'INFO');
	sendLog(`[UPDATE-PLAN][MAIN] Actualizadas exitosamente: ${updatedCount}`, 'INFO');
	sendLog(`[UPDATE-PLAN][MAIN] No encontradas: ${notFoundCount}`, 'INFO');
	sendLog(`[UPDATE-PLAN][MAIN] Eliminadas: ${deletedCount}`, 'INFO');

	// === GUARDAR ARCHIVO CON ExcelJS (PRESERVA FORMATO) ===
	// 📦1166 · Con un .xls se guarda en la COPIA .xlsx: el original queda intacto.
	await workbook.xlsx.writeFile(archivoAGuardar);

	sendLog(`[UPDATE-PLAN][MAIN] ✅ Archivo guardado exitosamente en: ${filePath}`, 'INFO');

	// Devolver rowIndex actualizados para actividades nuevas
	const updatedRowIndices = {};
	actividades.forEach(a => {
		if (a.rowIndex) updatedRowIndices[a.id] = a.rowIndex;
	});

	return {
		success: true,
		message: 'Archivo guardado exitosamente',
		updatedCount: updatedCount,
		notFoundCount: notFoundCount,
		deletedCount: deletedCount,
		updatedRowIndices: updatedRowIndices,
		/* 📦1166 · Se le dice a la interfaz QUÉ archivo se guardó: con un .xls
		   es la copia .xlsx, y la app tiene que seguir trabajando sobre ella. */
		savedTo: archivoAGuardar,
		savedToName: path.basename(archivoAGuardar),
		copiaCreada: copiaCreada,
		verificacion: verificacionCopia
	};

  } catch (error) {
    sendLog(`[UPDATE-PLAN][ERROR] Error al actualizar Plan de Trabajo: ${error.message}`, 'ERROR');
    sendLog(`[UPDATE-PLAN][ERROR] Stack: ${error.stack}`, 'ERROR');
    return { success: false, error: error.message };
  }
});

// ============================================================================
// Handler para reparar archivo de Plan de Trabajo corrompido por merges B:C
// Lee la plantilla .xls original y restaura los nombres de actividades perdidos
// en column B del .xlsx, además de eliminar merges B:C erróneos en filas de
// actividad.
// ============================================================================
ipcMain.handle('repair-plan-trabajo-excel', async (event, { filePath, templatePath }) => {
  try {
    sendLog(`[REPAIR-PLAN][MAIN] === INICIO REPARACIÓN PLAN DE TRABAJO ===`, 'INFO');
    sendLog(`[REPAIR-PLAN][MAIN] Archivo: ${filePath}`, 'INFO');

    // Resolve template path if not provided
    if (!templatePath) {
      // 📦1166 · Si lo que se repara es la COPIA .xlsx de un .xls, el hermano .xls
      // es la plantilla correcta: es el MISMO plan del MISMO año. La de utils/ es
      // del 2025 y sus filas no coinciden con las del cliente: usarla podría
      // escribir el responsable equivocado en el plan del cliente.
      const hermanoXls = rutaCopiaXlsxPlan(String(filePath || '')).replace(/\.xlsx$/i, '.xls');
      try { await fsp.access(hermanoXls); templatePath = hermanoXls; } catch(e) {}
    }
    if (!templatePath) {
      const templateFile = path.join(__dirname, 'utils', 'GI-FO-045 PLAN DE TRABAJO ANUAL 2025 SST.xls');
      try { await fsp.access(templateFile); templatePath = templateFile; } catch(e) {}
    }
    if (!templatePath) {
      // Try to find any .xls template in utils/
      const utilsDir = path.join(__dirname, 'utils');
      try {
        const files = await fsp.readdir(utilsDir);
        const xlsFile = files.find(f => f.endsWith('.xls') && f.toUpperCase().includes('PLAN DE TRABAJO'));
        if (xlsFile) templatePath = path.join(utilsDir, xlsFile);
      } catch(e) {}
    }
    if (!templatePath) {
      return { success: false, error: 'No se encontró la plantilla .xls original para restaurar los nombres de actividades' };
    }
    sendLog(`[REPAIR-PLAN][MAIN] Plantilla: ${templatePath}`, 'INFO');

    // Step 1: Read template .xls with SheetJS to get original activity names
    const templateWb = xlsx.readFile(templatePath);
    let templateSheet = null;
    for (const sheetName of templateWb.SheetNames) {
      const normalizedName = sheetName.toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      if (normalizedName.includes('PLAN DE TRABAJO')) {
        templateSheet = templateWb.Sheets[sheetName];
        break;
      }
    }
    if (!templateSheet && templateWb.SheetNames.length > 0) {
      templateSheet = templateWb.Sheets[templateWb.SheetNames[0]];
    }
    if (!templateSheet) {
      return { success: false, error: 'No se encontró hoja en la plantilla' };
    }

    const templateData = xlsx.utils.sheet_to_json(templateSheet, { header: 1, defval: '', range: 0 });
    sendLog(`[REPAIR-PLAN][MAIN] Plantilla leída: ${templateData.length} filas`, 'INFO');

        // Build map: rowIndex (1-based) → { name, responsable } from template
        const templateActivityMap = {};
        for (let i = 0; i < templateData.length; i++) {
            const row = templateData[i];
            const colA = String(row[0] || '').trim();
            const colB = String(row[1] || '').trim();
            const colC = String(row[2] || '').trim();
            if (colA && !isNaN(parseFloat(colA.replace(',', '.'))) && colB && colB.length > 2) {
                templateActivityMap[i + 1] = { name: colB, responsable: colC };
            }
        }
        sendLog(`[REPAIR-PLAN][MAIN] Actividades en plantilla: ${Object.keys(templateActivityMap).length}`, 'INFO');

    // Step 2: Read the corrupted .xlsx with ExcelJS
    const ExcelJS = require('exceljs');
    const workbook = new ExcelJS.Workbook();
    const fileBuffer = await fsp.readFile(filePath);
    await workbook.xlsx.load(fileBuffer);

    let worksheet = null;
    for (const ws of workbook.worksheets) {
      if (ws.name && ws.name.toUpperCase().includes('PLAN DE TRABAJO')) {
        worksheet = ws;
        break;
      }
    }
    if (!worksheet && workbook.worksheets.length > 0) {
      worksheet = workbook.worksheets[0];
    }
    if (!worksheet) {
      return { success: false, error: 'No se encontró hoja en el archivo' };
    }

    const START_ROW = 9;
    let unmergedCount = 0;
    let restoredCount = 0;

    // Step 3: Unmerge erroneous B:C merges on activity rows
    if (worksheet.model && worksheet.model.merges) {
      const mergesToRemove = [];
      const mergesToCheck = [...worksheet.model.merges];
      mergesToCheck.forEach(mergeRange => {
        const match = mergeRange.match(/^B(\d+):C(\d+)$/);
        if (match && match[1] === match[2]) {
          const row = parseInt(match[1]);
          if (row >= START_ROW) {
            const colA = worksheet.getRow(row).getCell(1).value;
            if (typeof colA === 'number') {
              mergesToRemove.push(mergeRange);
            }
          }
        }
      });

      mergesToRemove.forEach(mergeRange => {
        try {
          worksheet.unMergeCells(mergeRange);
          unmergedCount++;
          sendLog(`[REPAIR-PLAN][FIX] Merge eliminado: ${mergeRange}`, 'INFO');
        } catch(e) {
          sendLog(`[REPAIR-PLAN][WARN] Error al unmerge ${mergeRange}: ${e.message}`, 'WARN');
        }
      });
    }

        // Step 4: Restore activity names (B) and responsable (C) from template
        // After unmerge, column B retains the activity name (merge master),
        // but column C becomes null — the responsable is lost.
        let restoredNames = 0;
        let restoredResponsables = 0;
        const responsableValues = ['Profesional SST', 'Auxiliar SST', 'Coordinador SST', 'ARL', 'Responsable SST'];
        for (let r = START_ROW; r <= worksheet.rowCount; r++) {
            const row = worksheet.getRow(r);
            const colA = row.getCell(1).value;
            if (typeof colA !== 'number') continue;

            const currentB = row.getCell(2).value;
            const currentBStr = (typeof currentB === 'object' && currentB !== null && currentB.text)
                ? currentB.text : String(currentB || '');
            const currentC = row.getCell(3).value;
            const currentCStr = (typeof currentC === 'object' && currentC !== null && currentC.text)
                ? currentC.text : String(currentC || '');

            const templateInfo = templateActivityMap[r];

            // Restore column B if corrupted (rare: B shows responsable value)
            const isBCorrupted = responsableValues.some(rv => currentBStr.trim() === rv);
            if (isBCorrupted && templateInfo) {
                const isBHyperlink = typeof currentB === 'object' && currentB !== null && currentB.hyperlink;
                if (!isBHyperlink) {
                    row.getCell(2).value = templateInfo.name;
                    restoredNames++;
                    sendLog(`[REPAIR-PLAN][FIX] Fila ${r}: B restaurado de "${currentBStr}" a "${templateInfo.name.substring(0, 50)}"`, 'INFO');
                }
            }

            // Restore column C (responsable) if empty after unmerge
            if (!currentCStr.trim() && templateInfo && templateInfo.responsable) {
                row.getCell(3).value = templateInfo.responsable;
                restoredResponsables++;
                sendLog(`[REPAIR-PLAN][FIX] Fila ${r}: C restaurado a "${templateInfo.responsable}"`, 'INFO');
            }
      }
      restoredCount = restoredNames + restoredResponsables;

      // Step 5: Save
    await workbook.xlsx.writeFile(filePath);

    sendLog(`[REPAIR-PLAN][MAIN] === RESUMEN REPARACIÓN ===`, 'INFO');
    sendLog(`[REPAIR-PLAN][MAIN] Merges eliminados: ${unmergedCount}`, 'INFO');
    sendLog(`[REPAIR-PLAN][MAIN] Nombres restaurados: ${restoredCount}`, 'INFO');
    sendLog(`[REPAIR-PLAN][MAIN] ✅ Archivo reparado: ${filePath}`, 'INFO');

    return {
      success: true,
      message: `Reparación completada: ${unmergedCount} merges eliminados, ${restoredCount} nombres restaurados`,
      unmergedCount,
      restoredCount
    };
  } catch (error) {
    sendLog(`[REPAIR-PLAN][ERROR] Error al reparar: ${error.message}`, 'ERROR');
    sendLog(`[REPAIR-PLAN][ERROR] Stack: ${error.stack}`, 'ERROR');
    return { success: false, error: error.message };
  }
});

// ── K+AIR Calendar: Plan de Trabajo (placeholder v1) ──────────────────
// TODO v2: leer el cronograma del Plan de Trabajo Anual (Excel GI-FO-062 o similar)
// y mapear cada actividad con fecha a un evento { id, title, date, start, end, type: 'plan' }.
// P0-CRO-AUDIT-3 (2026-09-07) — Limitación conocida: el Excel "Plan de Trabajo
// Anual" tiene un formato variable por empresa (filas con año, actividad,
// responsable, fecha) y NO está documentado. Implementar el mapper sin spec
// es riesgoso. Por ahora devolvemos [] con log explícito para que el calendario
// muestre solo las otras 11 fuentes. Requiere acción del usuario: documentar
// el formato del Excel o aportar un archivo de muestra para implementar.
//
// TODO (requiere user input):
//   1. User documenta estructura del Excel de Plan de Trabajo Anual:
//      - ¿En qué hoja están los eventos del año actual?
//      - ¿Qué columnas tienen (fecha, actividad, responsable, ...)?
//      - ¿Cómo se marca si está cumplido?
//   2. Con la spec, implementar el mapper similar a _leerCapacitacionesDeEmpresa
//      (main.js:5299) que ya tiene el patrón para leer Excels de cronogramas.
ipcMain.handle('plan-trabajo:get-events', async (event, range) => {
  sendLog('[CAL-PLAN-TRABAJO] STUB — requiere spec del Excel Plan de Trabajo. Devolviendo [] hasta entonces.', 'INFO');
  return { success: true, data: [] };
});

// ── K+AIR Calendar: Recordatorio Acta COPASST (📦522 — mensual global) ──
// 📅 Recordatorio mensual: "Realizar Acta del COPASST" el día 1 de cada mes.
// Recordatorio LEGAL — todas las empresas con COPASST deben levantar acta
// mensualmente segun el Decreto 614/1984 y la Resolucion 0312/2019 (numeral
// 1.1.6 del estandar). El recordatorio aparece el dia 1 con texto que
// recuerda el plazo: "dentro de los primeros 5 dias habiles del mes".
//
// Genera 1 evento por mes en el rango. No depende de la empresa — es global.
// El adapter del calendario lo consume. Se cachea la lista en memoria
// (los eventos del año en curso se generan una sola vez por sesion).
//
// Params: { start?: 'YYYY-MM-DD', end?: 'YYYY-MM-DD' }
// Si no se pasa rango, se generan los 12 meses del año actual.
// Task 5 — lógica extraída a función nombrada: la MISMA función sirve para el
// handler IPC y para la fuente de notificaciones (no duplicar la lógica
// fin de semana→lunes).
async function _genRecordatorioCopasstEvents(params) {
  try {
    const params2 = params || {};
    const now = new Date();
    const currentYear = now.getFullYear();

    // Determinar rango: si no viene, usar el año completo
    let startStr = params2.start;
    let endStr = params2.end;
    if (!startStr || !endStr) {
      startStr = `${currentYear}-01-01`;
      endStr = `${currentYear}-12-31`;
    }

    const startDate = new Date(startStr + 'T00:00:00');
    const endDate = new Date(endStr + 'T23:59:59');
    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
      return { success: false, error: { code: 'INVALID_INPUT', message: 'start/end inválidos' } };
    }

    const events = [];
    // Iterar mes a mes desde el primer mes del rango hasta el ultimo
    const cursor = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
    const endCursor = new Date(endDate.getFullYear(), endDate.getMonth(), 1);
    while (cursor <= endCursor) {
      const year = cursor.getFullYear();
      const monthIdx = cursor.getMonth();
      const monthNum = String(monthIdx + 1).padStart(2, '0');

      // 📅 Si el dia 1 cae sabado (6) o domingo (0), mover al siguiente dia habil
      // (lunes = 1, ... viernes = 5). Esto evita que el recordatorio caiga en
      // fin de semana donde nadie lo va a ver. getDay() devuelve 0 (Dom) a 6 (Sab).
      const dayOfWeek = cursor.getDay();
      let adjustedDay = 1;
      let ajusteTexto = '';
      if (dayOfWeek === 6) {
        // Sabado → mover al lunes (dia 3)
        adjustedDay = 3;
        ajusteTexto = ' (1° cae sábado, se muestra el lunes 3)';
      } else if (dayOfWeek === 0) {
        // Domingo → mover al lunes (dia 2)
        adjustedDay = 2;
        ajusteTexto = ' (1° cae domingo, se muestra el lunes 2)';
      }
      const dayStr = String(adjustedDay).padStart(2, '0');
      const dateStr = `${year}-${monthNum}-${dayStr}`;

      events.push({
        id: `recordatorio-copasst-${year}-${monthNum}-${dayStr}`,
        type: 'recordatorio_copasst',
        title: 'Realizar Acta del COPASST',
        date: dateStr,
        start: '00:00',
        end: '23:59',
        allDay: true,
        color: '#ea580c',
        source: 'recordatorio_copasst',
        meta: {
          plazoTexto: 'Dentro de los primeros 5 días hábiles del mes' + ajusteTexto,
          mes: monthIdx + 1,
          year: year,
          diaOriginal: 1,
          diaMostrado: adjustedDay,
          esFinDeSemana: dayOfWeek === 0 || dayOfWeek === 6,
          norma: 'Decreto 614/1984 · Res. 0312/2019 estándar 1.1.6'
        }
      });

      cursor.setMonth(cursor.getMonth() + 1);
    }

    return { success: true, data: events };
  } catch (e) {
    sendLog(`[CAL-COPASST] Error generando recordatorios: ${e.message}`, 'ERROR');
    return { success: false, error: { code: 'GET_EVENTS_FAILED', message: e.message } };
  }
}
// Handler IPC: la MISMA función, reusada como fuente de notificaciones (Task 5).
ipcMain.handle('recordatorio-copasst:get-events', function (event, params) {
  return _genRecordatorioCopasstEvents(params);
});

// ── K+AIR Calendar: Recordatorio Acta Comite de Convivencia (📦523) ─────
// 📅 Recordatorio TRIMESTRAL alineado con el ciclo de auto-llenado del
// acta (main.js:11457 CONVIVENCIA_CYCLE_MONTHS = [2, 5, 8, 11]). El
// boton "Autollenado" del modulo sugiere la proxima reunion siguiendo
// ese mismo ciclo Feb/May/Ago/Nov, por eso el calendario refleja
// exactamente esas 4 reuniones al ano. Aparece el dia 1 del mes del
// ciclo (movido al lunes si cae en fin de semana), color cyan #0891b2
// para distinguirse del naranja de COPASST.
//
// (Nota historica: la Res. 0312/2019 estandar 6.2.2 y la Ley 1010/2006
// piden reuniones mensuales, pero el autofill de la app esta
// configurado en ciclo trimestral desde su creacion — el calendario
// refleja la configuracion real de la app, no el maximo legal. Si en
// algun momento se cambia el autofill a mensual, sincronizar este
// array con [1..12] tambien.)
const CONVIVENCIA_RECORDATORIO_MONTHS = [2, 5, 8, 11]; // Feb, May, Ago, Nov
// Task 5 — misma extracción que COPASST (misma función para IPC y fuente).
async function _genRecordatorioConvivenciaEvents(params) {
  try {
    const params2 = params || {};
    const now = new Date();
    const currentYear = now.getFullYear();

    let startStr = params2.start;
    let endStr = params2.end;
    if (!startStr || !endStr) {
      startStr = `${currentYear}-01-01`;
      endStr = `${currentYear}-12-31`;
    }

    const startDate = new Date(startStr + 'T00:00:00');
    const endDate = new Date(endStr + 'T23:59:59');
    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
      return { success: false, error: { code: 'INVALID_INPUT', message: 'start/end inválidos' } };
    }

    const events = [];
    const cursor = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
    const endCursor = new Date(endDate.getFullYear(), endDate.getMonth(), 1);
    while (cursor <= endCursor) {
      const year = cursor.getFullYear();
      const monthIdx = cursor.getMonth();
      const monthNum = monthIdx + 1; // 1-12, sin padding todavía

      // Solo generar recordatorio en los meses del ciclo trimestral
      if (!CONVIVENCIA_RECORDATORIO_MONTHS.includes(monthNum)) {
        cursor.setMonth(cursor.getMonth() + 1);
        continue;
      }

      const monthStr = String(monthNum).padStart(2, '0');

      // Misma logica que COPASST: si dia 1 cae en fin de semana, mover al lunes
      const dayOfWeek = cursor.getDay();
      let adjustedDay = 1;
      let ajusteTexto = '';
      if (dayOfWeek === 6) {
        adjustedDay = 3;
        ajusteTexto = ' (1° cae sábado, se muestra el lunes 3)';
      } else if (dayOfWeek === 0) {
        adjustedDay = 2;
        ajusteTexto = ' (1° cae domingo, se muestra el lunes 2)';
      }
      const dayStr = String(adjustedDay).padStart(2, '0');
      const dateStr = `${year}-${monthStr}-${dayStr}`;

      events.push({
        id: `recordatorio-convivencia-${year}-${monthStr}-${dayStr}`,
        type: 'recordatorio_convivencia',
        title: 'Realizar Acta del Comité de Convivencia',
        date: dateStr,
        start: '00:00',
        end: '23:59',
        allDay: true,
        color: '#0891b2',
        source: 'recordatorio_convivencia',
        meta: {
          plazoTexto: 'Reunión trimestral del Comité de Convivencia' + ajusteTexto,
          mes: monthNum,
          year: year,
          diaOriginal: 1,
          diaMostrado: adjustedDay,
          esFinDeSemana: dayOfWeek === 0 || dayOfWeek === 6,
          ciclo: 'Trimestral (Feb, May, Ago, Nov)',
          norma: 'Res. 0312/2019 estándar 6.2.2 · Ley 1010/2006'
        }
      });

      cursor.setMonth(cursor.getMonth() + 1);
    }

    return { success: true, data: events };
  } catch (e) {
    sendLog(`[CAL-CONVIVENCIA] Error generando recordatorios: ${e.message}`, 'ERROR');
    return { success: false, error: { code: 'GET_EVENTS_FAILED', message: e.message } };
  }
}
// Handler IPC: la MISMA función, reusada como fuente de notificaciones (Task 5).
ipcMain.handle('recordatorio-convivencia:get-events', function (event, params) {
  return _genRecordatorioConvivenciaEvents(params);
});

// ── K+AIR Calendar: Recordatorio Actualización Presupuesto (📦524) ──────
// 📅 Recordatorio MENSUAL con 2 eventos por mes: día 5 (cierre de los
// "5 primeros días" del mes) y día 20 (cierre de los "20 primeros días").
// Si la fecha cae en fin de semana se mueve al lunes siguiente (mismo
// patrón que COPASST/Convivencia). Color emerald #10b981 (verde monetario)
// para distinguirse del naranja COPASST y cyan Convivencia.
//
// Genera 24 eventos por año (2/mes × 12). No depende de empresa — es global
// (la actualización de presupuesto es un recordatorio operativo, no legal).
const VENTANAS_PRESUPUESTO = [
  { day: 5,  ventana: '5 primeros días' },
  { day: 20, ventana: '20 primeros días' }
];
// Task 5 — misma extracción que COPASST (misma función para IPC y fuente).
async function _genRecordatorioPresupuestoEvents(params) {
  try {
    const params2 = params || {};
    const now = new Date();
    const currentYear = now.getFullYear();

    let startStr = params2.start;
    let endStr = params2.end;
    if (!startStr || !endStr) {
      startStr = `${currentYear}-01-01`;
      endStr = `${currentYear}-12-31`;
    }

    const startDate = new Date(startStr + 'T00:00:00');
    const endDate = new Date(endStr + 'T23:59:59');
    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
      return { success: false, error: { code: 'INVALID_INPUT', message: 'start/end inválidos' } };
    }

    const events = [];
    const cursor = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
    const endCursor = new Date(endDate.getFullYear(), endDate.getMonth(), 1);
    while (cursor <= endCursor) {
      const year = cursor.getFullYear();
      const monthIdx = cursor.getMonth();
      const monthNum = monthIdx + 1;
      const monthStr = String(monthNum).padStart(2, '0');

      for (const v of VENTANAS_PRESUPUESTO) {
        const dayDate = new Date(year, monthIdx, v.day);
        const dayOfWeek = dayDate.getDay();
        let adjustedDay = v.day;
        let ajusteTexto = '';
        if (dayOfWeek === 6) {
          // Sábado → lunes siguiente (v.day + 2)
          adjustedDay = v.day + 2;
          ajusteTexto = ` (día ${v.day} cae sábado, se muestra lunes ${adjustedDay})`;
        } else if (dayOfWeek === 0) {
          // Domingo → lunes siguiente (v.day + 1)
          adjustedDay = v.day + 1;
          ajusteTexto = ` (día ${v.day} cae domingo, se muestra lunes ${adjustedDay})`;
        }
        const dayStr = String(adjustedDay).padStart(2, '0');
        const dateStr = `${year}-${monthStr}-${dayStr}`;

        events.push({
          id: `recordatorio-presupuesto-${v.ventana.replace(/\s/g, '')}-${year}-${monthStr}-${dayStr}`,
          type: 'recordatorio_presupuesto',
          title: `Actualización de Presupuesto (${v.ventana})`,
          date: dateStr,
          start: '00:00',
          end: '23:59',
          allDay: true,
          color: '#10b981',
          source: 'recordatorio_presupuesto',
          meta: {
            plazoTexto: `Cierre de los ${v.ventana} del mes` + ajusteTexto,
            mes: monthNum,
            year: year,
            ventana: v.ventana,
            diaOriginal: v.day,
            diaMostrado: adjustedDay,
            esFinDeSemana: dayOfWeek === 0 || dayOfWeek === 6,
            ciclo: 'Mensual (día 5 y día 20)'
          }
        });
      }

      cursor.setMonth(cursor.getMonth() + 1);
    }

    return { success: true, data: events };
  } catch (e) {
    sendLog(`[CAL-PRESUPUESTO] Error generando recordatorios: ${e.message}`, 'ERROR');
    return { success: false, error: { code: 'GET_EVENTS_FAILED', message: e.message } };
  }
}
// Handler IPC: la MISMA función, reusada como fuente de notificaciones (Task 5).
ipcMain.handle('recordatorio-presupuesto:get-events', function (event, params) {
  return _genRecordatorioPresupuestoEvents(params);
});

// ── K+AIR Calendar: Recordatorio Afiliación al SSSI (📦525) ────────────
// 📅 Recordatorio MENSUAL: día 10 (cierre de los "10 primeros días" del
// mes). Recordatorio LEGAL-OPERATIVO: en Colombia, la afiliación al
// Sistema de Seguridad Social Integral (SSSI) — salud (EPS), pensión
// (AFP), riesgos laborales (ARL) — debe mantenerse actualizada con
// los ingresos y retiros del mes (Ley 100/1993, Decreto 1295/1994,
// Decreto 806/1998 art. 16). El usuario tiene los 10 primeros días
// del mes para reportar novedades de personal. Si el día 10 cae en
// fin de semana se mueve al lunes siguiente (mismo patrón que COPASST
// /Convivencia/Presupuesto). Color amber #f59e0b para distinguirse
// del resto.
//
// Genera 12 eventos por año (1/mes × 12). No depende de empresa — es global.
// Task 5 — misma extracción que COPASST (misma función para IPC y fuente).
async function _genRecordatorioAfiliacionEvents(params) {
  try {
    const params2 = params || {};
    const now = new Date();
    const currentYear = now.getFullYear();

    let startStr = params2.start;
    let endStr = params2.end;
    if (!startStr || !endStr) {
      startStr = `${currentYear}-01-01`;
      endStr = `${currentYear}-12-31`;
    }

    const startDate = new Date(startStr + 'T00:00:00');
    const endDate = new Date(endStr + 'T23:59:59');
    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
      return { success: false, error: { code: 'INVALID_INPUT', message: 'start/end inválidos' } };
    }

    const events = [];
    const cursor = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
    const endCursor = new Date(endDate.getFullYear(), endDate.getMonth(), 1);
    while (cursor <= endCursor) {
      const year = cursor.getFullYear();
      const monthIdx = cursor.getMonth();
      const monthNum = monthIdx + 1;
      const monthStr = String(monthNum).padStart(2, '0');

      // 1 evento por mes: día 10 (cierre de los 10 primeros días)
      const dayDate = new Date(year, monthIdx, 10);
      const dayOfWeek = dayDate.getDay();
      let adjustedDay = 10;
      let ajusteTexto = '';
      if (dayOfWeek === 6) {
        // Sábado → lunes siguiente (10 + 2 = 12)
        adjustedDay = 12;
        ajusteTexto = ' (día 10 cae sábado, se muestra lunes 12)';
      } else if (dayOfWeek === 0) {
        // Domingo → lunes siguiente (10 + 1 = 11)
        adjustedDay = 11;
        ajusteTexto = ' (día 10 cae domingo, se muestra lunes 11)';
      }
      const dayStr = String(adjustedDay).padStart(2, '0');
      const dateStr = `${year}-${monthStr}-${dayStr}`;

      events.push({
        id: `recordatorio-afiliacion-${year}-${monthStr}-${dayStr}`,
        type: 'recordatorio_afiliacion',
        title: 'Actualización de Afiliación al SSSI',
        date: dateStr,
        start: '00:00',
        end: '23:59',
        allDay: true,
        color: '#f59e0b',
        source: 'recordatorio_afiliacion',
        meta: {
          plazoTexto: 'Cierre de los 10 primeros días del mes para reportar novedades' + ajusteTexto,
          mes: monthNum,
          year: year,
          ventana: '10 primeros días',
          diaOriginal: 10,
          diaMostrado: adjustedDay,
          esFinDeSemana: dayOfWeek === 0 || dayOfWeek === 6,
          ciclo: 'Mensual (día 10)',
          norma: 'Ley 100/1993 · Decreto 1295/1994 · Decreto 806/1998 art. 16'
        }
      });

      cursor.setMonth(cursor.getMonth() + 1);
    }

    return { success: true, data: events };
  } catch (e) {
    sendLog(`[CAL-AFILIACION] Error generando recordatorios: ${e.message}`, 'ERROR');
    return { success: false, error: { code: 'GET_EVENTS_FAILED', message: e.message } };
  }
}
// Handler IPC: la MISMA función, reusada como fuente de notificaciones (Task 5).
ipcMain.handle('recordatorio-afiliacion:get-events', function (event, params) {
  return _genRecordatorioAfiliacionEvents(params);
});

// ── K+AIR Calendar: Recordatorio Actualización Inducciones (📦525) ──────
// 📅 Recordatorio MENSUAL: día 2 (cierre de los "2 primeros días" del
// mes). Recordatorio LEGAL-OPERATIVO: en Colombia, todo trabajador
// nuevo debe recibir inducción antes de iniciar sus tareas (Decreto
// 1072/2015 art. 2.2.4.6.11). El usuario tiene los 2 primeros días
// del mes para actualizar el registro de inducciones del mes anterior
// (nuevos ingresos, reinducciones, etc.). Si el día 2 cae en fin de
// semana se mueve al lunes siguiente (mismo patrón que el resto de
// recordatorios). Color indigo #6366f1 para distinguirse del resto.
//
// Genera 12 eventos por año (1/mes × 12). No depende de empresa — es global.
// Task 5 — misma extracción que COPASST (misma función para IPC y fuente).
async function _genRecordatorioInduccionesEvents(params) {
  try {
    const params2 = params || {};
    const now = new Date();
    const currentYear = now.getFullYear();

    let startStr = params2.start;
    let endStr = params2.end;
    if (!startStr || !endStr) {
      startStr = `${currentYear}-01-01`;
      endStr = `${currentYear}-12-31`;
    }

    const startDate = new Date(startStr + 'T00:00:00');
    const endDate = new Date(endStr + 'T23:59:59');
    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
      return { success: false, error: { code: 'INVALID_INPUT', message: 'start/end inválidos' } };
    }

    const events = [];
    const cursor = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
    const endCursor = new Date(endDate.getFullYear(), endDate.getMonth(), 1);
    while (cursor <= endCursor) {
      const year = cursor.getFullYear();
      const monthIdx = cursor.getMonth();
      const monthNum = monthIdx + 1;
      const monthStr = String(monthNum).padStart(2, '0');

      // 1 evento por mes: día 2 (cierre de los 2 primeros días)
      const dayDate = new Date(year, monthIdx, 2);
      const dayOfWeek = dayDate.getDay();
      let adjustedDay = 2;
      let ajusteTexto = '';
      if (dayOfWeek === 6) {
        // Sábado → lunes siguiente (2 + 2 = 4)
        adjustedDay = 4;
        ajusteTexto = ' (día 2 cae sábado, se muestra lunes 4)';
      } else if (dayOfWeek === 0) {
        // Domingo → lunes siguiente (2 + 1 = 3)
        adjustedDay = 3;
        ajusteTexto = ' (día 2 cae domingo, se muestra lunes 3)';
      }
      const dayStr = String(adjustedDay).padStart(2, '0');
      const dateStr = `${year}-${monthStr}-${dayStr}`;

      events.push({
        id: `recordatorio-inducciones-${year}-${monthStr}-${dayStr}`,
        type: 'recordatorio_inducciones',
        title: 'Actualización de Inducciones',
        date: dateStr,
        start: '00:00',
        end: '23:59',
        allDay: true,
        color: '#6366f1',
        source: 'recordatorio_inducciones',
        meta: {
          plazoTexto: 'Cierre de los 2 primeros días del mes para actualizar registro de inducciones' + ajusteTexto,
          mes: monthNum,
          year: year,
          ventana: '2 primeros días',
          diaOriginal: 2,
          diaMostrado: adjustedDay,
          esFinDeSemana: dayOfWeek === 0 || dayOfWeek === 6,
          ciclo: 'Mensual (día 2)',
          norma: 'Decreto 1072/2015 art. 2.2.4.6.11'
        }
      });

      cursor.setMonth(cursor.getMonth() + 1);
    }

    return { success: true, data: events };
  } catch (e) {
    sendLog(`[CAL-INDUCCIONES] Error generando recordatorios: ${e.message}`, 'ERROR');
    return { success: false, error: { code: 'GET_EVENTS_FAILED', message: e.message } };
  }
}
// Handler IPC: la MISMA función, reusada como fuente de notificaciones (Task 5).
ipcMain.handle('recordatorio-inducciones:get-events', function (event, params) {
  return _genRecordatorioInduccionesEvents(params);
});

// ── K+AIR Calendar: Capacitaciones (📦495 — implementación real) ──────
// Lee el Excel de cronograma de capacitaciones de la empresa actual y
// devuelve cada capacitación con fecha válida como evento del calendario.
// payload esperado: { start?: 'YYYY-MM-DD', end?: 'YYYY-MM-DD', currentCompany?: string }
// Devuelve: { success: true, data: [{ id, title, date, start, end, type: 'capacitacion', estado }] }
//
// Degradación elegante: si la empresa no tiene archivo de cronograma, si Drive
// lo tiene bloqueado, o si no encuentra la hoja del año actual, devuelve []
// y loggea warning — el calendario sigue mostrando los otros tipos de eventos.
// 📦543 — Helper que lee las capacitaciones de UNA empresa desde su Excel.
// Extraido del handler original para poder llamarlo en loop cuando el scope
// es 'all' (mostrar todas las empresas en el calendario).
async function _leerCapacitacionesDeEmpresa(currentCompany, start, end, horas) {
  console.log('[CAL-CAP] === _leerCapacitacionesDeEmpresa para', currentCompany, '===');
  try {
    if (!currentCompany || currentCompany === 'default_company') {
      return { success: true, data: [] };
    }

    // 1. Resolver la ruta del submódulo "1.2.1 Programa de capacitación Anual"
    let submodulePath = null;
    try {
      const configRaw = await fsp.readFile(configPath, 'utf8').catch(() => '{}');
      const config = JSON.parse(configRaw);
      const companyRoot = config.companyPaths && config.companyPaths[currentCompany];
      const actualStructure = companyRoot && companyRoot.structure && companyRoot.structure.structure;
      if (actualStructure) {
        // Búsqueda específica en "1. Recursos" → submódulo que empiece con "1.2.1"
        const resourcesFolder = actualStructure.subdirectories && actualStructure.subdirectories['1. Recursos'];
        if (resourcesFolder) {
          submodulePath = searchInStructure(resourcesFolder, '1.2.1');
        }
        // Fallback: buscar en toda la estructura
        if (!submodulePath) {
          submodulePath = searchInStructure(actualStructure, '1.2.1');
        }
      }
    } catch (err) {
      console.log('[CAL-CAP] ERROR leyendo config:', err.message);
      sendLog(`[CAL-CAP] Error leyendo config: ${err.message}`, 'WARN');
    }

    if (!submodulePath) {
      return { success: true, data: [] };
    }

    // 2. Listar la carpeta y buscar archivos de cronograma (.xlsx/.xls)
    let files;
    try {
      files = await fsp.readdir(submodulePath);
    } catch (err) {
      return { success: true, data: [] };
    }

    const cronogramaFile = files.find(name => {
      const lower = name.toLowerCase();
      return lower.includes('cronograma') && (lower.endsWith('.xlsx') || lower.endsWith('.xls')) && !lower.startsWith('~$');
    });

    if (!cronogramaFile) {
      return { success: true, data: [] };
    }

    const filePath = require('path').join(submodulePath, cronogramaFile);

    // 3. Leer el Excel — usar xlsx (SheetJS) consistente con init-excel
    let workbook;
    try {
      workbook = xlsx.readFile(filePath);
    } catch (err) {
      return { success: true, data: [] };
    }

    // 4. Buscar la hoja del año actual (preferentemente), si no, la primera Matriz Cap.*
    const currentYear = new Date().getFullYear();
    const matrixPatternCurrent = new RegExp(`Matriz Cap\\.\\s*${currentYear}`, 'i');
    let sheetName = (workbook.SheetNames || []).find(n => matrixPatternCurrent.test(n));
    if (!sheetName) {
      sheetName = (workbook.SheetNames || []).find(n => /Matriz Cap\./i.test(n));
    }
    if (!sheetName) {
      sheetName = workbook.SheetNames && workbook.SheetNames[0];
    }

    if (!sheetName) {
      return { success: true, data: [] };
    }

    // 5. Parsear las filas de la hoja
    const worksheet = workbook.Sheets[sheetName];
    if (!worksheet || !worksheet['!ref']) {
      return { success: true, data: [] };
    }
    const allData = xlsx.utils.sheet_to_json(worksheet, { header: 1, raw: false, defval: '' });

    // 📦495-fix — Detección robusta de la fila de header.
    const HEADER_HINTS = {
      colNombre: ['nombre', 'capacitacion', 'capacitación', 'tema', 'descripcion', 'descripción'],
      colFecha:  ['fecha', 'date', 'programada', 'f. programada', 'f.programada'],
      colEstado: ['estado', 'status', 'indicador', 'ejecutado', 'realizada']
    };

    let headerRowIdx = -1;
    let colNombre = -1, colFecha = -1, colEstado = -1;

    for (let i = 0; i < Math.min(20, allData.length); i++) {
      const row = allData[i];
      if (!Array.isArray(row)) continue;
      let foundNombre = -1, foundFecha = -1, foundEstado = -1;
      for (let j = 0; j < row.length; j++) {
        const cell = String(row[j] || '').toLowerCase().trim();
        if (!cell) continue;
        if (foundNombre < 0 && HEADER_HINTS.colNombre.some(h => cell.includes(h))) foundNombre = j;
        if (foundFecha < 0 && HEADER_HINTS.colFecha.some(h => cell.includes(h))) foundFecha = j;
        if (foundEstado < 0 && HEADER_HINTS.colEstado.some(h => cell.includes(h))) foundEstado = j;
      }
      const matches = [foundNombre, foundFecha, foundEstado].filter(v => v >= 0).length;
      if (matches >= 2) {
        headerRowIdx = i;
        colNombre = foundNombre;
        colFecha = foundFecha;
        colEstado = foundEstado;
        break;
      }
    }

    if (headerRowIdx < 0) {
      headerRowIdx = 5;
      colNombre = colNombre >= 0 ? colNombre : 1;
      colFecha  = colFecha  >= 0 ? colFecha  : 3;
      colEstado = colEstado >= 0 ? colEstado : 8;
    } else {
      if (colNombre < 0) colNombre = 1;
      if (colFecha  < 0) colFecha  = 3;
      if (colEstado < 0) colEstado = 8;
    }

    const dataRows = allData.slice(headerRowIdx + 1);

    // 6. Mapear las filas válidas a eventos
    const events = [];
    let skippedNoFecha = 0;
    let skippedNoNombre = 0;
    let skippedNoHora = 0;
    for (let i = 0; i < dataRows.length; i++) {
      const row = dataRows[i];
      if (!Array.isArray(row) || row.length < Math.max(colNombre, colFecha, colEstado)) continue;

      const getCell = (cell) => {
        if (cell === null || cell === undefined) return '';
        if (typeof cell === 'object' && cell.value !== undefined) return cell.value;
        return String(cell);
      };

      const nombre = String(getCell(row[colNombre]) || '').trim();
      if (!nombre || nombre.length < 3) { skippedNoNombre++; continue; }
      if (nombre.toLowerCase().includes('nombre de la')) { skippedNoNombre++; continue; }
      if (nombre.toLowerCase().includes('total capacitaciones')) break;

      let fechaProgramada = null;
      const fechaValue = getCell(row[colFecha]);
      if (fechaValue) {
        if (typeof fechaValue === 'number' && fechaValue >= 1) {
          const utc = new Date((fechaValue - 25569) * 86400 * 1000);
          if (!isNaN(utc.getTime())) {
            fechaProgramada = `${utc.getUTCFullYear()}-${String(utc.getUTCMonth() + 1).padStart(2, '0')}-${String(utc.getUTCDate()).padStart(2, '0')}`;
          }
        } else {
          const fStr = String(fechaValue).trim();
          let parsed = null;
          let m = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/.exec(fStr);
          if (m) parsed = new Date(parseInt(m[3]), parseInt(m[2]) - 1, parseInt(m[1]));
          if (!parsed) {
            m = /^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/.exec(fStr);
            if (m) parsed = new Date(parseInt(m[1]), parseInt(m[2]) - 1, parseInt(m[3]));
          }
          if (!parsed) parsed = new Date(fStr);
          if (parsed && !isNaN(parsed.getTime()) && parsed.getFullYear() >= 1900) {
            fechaProgramada = `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
          }
        }
      }

      if (!fechaProgramada) { skippedNoFecha++; continue; }

      const estadoRaw = String(getCell(row[colEstado]) || '').trim();
      const estado = estadoRaw || 'Pendiente';

      // 📦 Fase 2 — Aplicar hora persistida en localStorage (sidecar del adapter).
      // Mapa {nombreCapacitacion: 'HH:MM'} enviado por el renderer en cada llamada
      // a `capacitaciones:get-events`. Si la capacitación no tiene hora persistida,
      // el evento queda con start/end null (compat: el render del calendario le
      // pone 09:00 por default).
      const horasSidecar = (typeof horas === 'object' && horas) ? horas : {};
      // 🐛bug-fix — Normalización robusta del lookup. El Excel puede tener el
      // nombre en NFD ("ó" = "o" + U+0301) mientras que el HTML input lo guarda
      // en NFC ("ó" = U+00F3). Visualmente iguales pero `===` falla. También
      // manejamos: trim, espacios múltiples, y fallback case-insensitive.
      const _normKey = (k) => (k || '').normalize('NFC').trim().replace(/\s+/g, ' ');
      const horasNormalized = {};
      for (const k of Object.keys(horasSidecar)) {
        horasNormalized[_normKey(k)] = horasSidecar[k];
      }
      const nombreNorm = _normKey(nombre);
      let horaGuardada = horasNormalized[nombreNorm];
      if (!horaGuardada) {
        // Fallback: case-insensitive
        const lower = nombreNorm.toLowerCase();
        for (const k of Object.keys(horasNormalized)) {
          if (k.toLowerCase() === lower) { horaGuardada = horasNormalized[k]; break; }
        }
      }
      let start = null, end = null;
      if (horaGuardada && /^\d{2}:\d{2}$/.test(horaGuardada)) {
        start = horaGuardada;
        const [h, m] = horaGuardada.split(':').map(Number);
        // 🐛bug-fix — Extraer duración del Excel. El código original tenía una
        // variable `duracion` en otro scope que ya no existe. La leemos
        // directamente de la celda [colDuracion] si está disponible, sino
        // fallback a 2h.
        let durH = 2;
        if (typeof colDuracion !== 'undefined' && colDuracion >= 0 && row[colDuracion] != null) {
            const rawDur = getCell(row[colDuracion]);
            durH = parseFloat(String(rawDur).replace(/[^\d.]/g, '')) || 2;
        }
        const startMin = h * 60 + m;
        const endMin = startMin + Math.round(durH * 60);
        const endH = Math.floor(endMin / 60) % 24;
        const endM = endMin % 60;
        end = `${String(endH).padStart(2,'0')}:${String(endM).padStart(2,'0')}`;
      }

      // 📦 Filtro de HORA: solo incluir en el calendario las capacitaciones
      // que tengan hora persistida en el sidecar. Las que no tienen hora
      // quedan con start/end null y se excluyen acá. El Listado del módulo
      // Capacitaciones sigue mostrándolas todas (la UI avisa con un toast
      // al cargar el año si hay caps sin hora).
      if (!start || !end) {
        skippedNoHora++;
        continue;
      }

      events.push({
        // 📦543 — Prefijar id con companyKey para que cuando se mezclan
        // empresas en scope='all' no haya colisiones de id.
        id: 'cap-' + currentCompany + '-' + String(i + 1) + '-' + nombre.toLowerCase().replace(/[^a-z0-9]+/g, '-').substring(0, 40),
        title: nombre,
        date: fechaProgramada,
        start,
        end,
        type: 'capacitacion',
        estado,
        // 📦543 — Incluir empresa en el evento para que la UI pueda mostrarlo
        // o agruparlo cuando se ven todas las empresas.
        empresa: currentCompany
      });
    }

    sendLog(`[CAL-CAP] ${events.length} eventos de capacitaciones para ${currentCompany} (omitidas: ${skippedNoNombre} sin nombre, ${skippedNoFecha} sin fecha, ${skippedNoHora} sin hora)`, 'INFO');
    return { success: true, data: events };
  } catch (err) {
    console.error('[CAL-CAP] ERROR inesperado:', err.message);
    return { success: true, data: [] };
  }
}

// 📦543 — Handler IPC del calendario. Soporta scope='all' para mostrar
// capacitaciones de TODAS las empresas (usado por el toggle "Todas las
// empresas" del calendario). Para una sola empresa, llama al helper.
ipcMain.handle('capacitaciones:get-events', async (event, payload) => {
  console.log('[CAL-CAP] === INICIO get-events ===');
  console.log('[CAL-CAP] payload recibido:', JSON.stringify(payload));

  try {
    // Acepta tanto un objeto {range} como un objeto directo {start, end, currentCompany}
    const { start, end, currentCompany } = payload && typeof payload === 'object'
      ? payload
      : { start: (payload && payload.start), end: (payload && payload.end), currentCompany: null };

    console.log('[CAL-CAP] start=', start, 'end=', end, 'currentCompany=', currentCompany);

    // 📦 Fase 2 — Extraer mapa de horas del sidecar del payload. Default {}.
    const horasSidecar = (payload && payload.horas && typeof payload.horas === 'object')
      ? payload.horas : {};
    console.log('[CAL-CAP] horas sidecar:', Object.keys(horasSidecar).length, 'capacitaciones con hora');

    // Si hay empresa valida (no null ni 'default_company'), leer solo de ella
    if (currentCompany && currentCompany !== 'default_company') {
      return _leerCapacitacionesDeEmpresa(currentCompany, start, end, horasSidecar);
    }

    // 📦543 — Sin empresa actual: si el scope es 'all', leer de TODAS las
    // empresas del config. Si no, devolver [] (comportamiento original).
    const scope = (payload && payload.scope) || 'company';
    if (scope !== 'all') {
      console.log('[CAL-CAP] WARN: Sin empresa actual, devolviendo []');
      sendLog('[CAL-CAP] Sin empresa actual, devolviendo []', 'WARN');
      return { success: true, data: [] };
    }

    // Scope='all' → iterar todas las empresas del config
    let config;
    try {
      const configRaw = await fsp.readFile(configPath, 'utf8').catch(() => '{}');
      config = JSON.parse(configRaw);
    } catch (err) {
      console.log('[CAL-CAP] ERROR leyendo config para scope=all:', err.message);
      return { success: true, data: [] };
    }
    const allCompanies = Object.keys((config && config.companyPaths) || {});
    console.log('[CAL-CAP] scope=all → iterando', allCompanies.length, 'empresas:', allCompanies.join(', '));

    const allEvents = [];
    for (const company of allCompanies) {
      const result = await _leerCapacitacionesDeEmpresa(company, start, end, horasSidecar);
      if (result && result.success && Array.isArray(result.data)) {
        allEvents.push.apply(allEvents, result.data);
      }
    }
    sendLog(`[CAL-CAP] scope=all: ${allEvents.length} eventos totales de ${allCompanies.length} empresas`, 'INFO');
    return { success: true, data: allEvents };
  } catch (err) {
    console.error('[CAL-CAP] ERROR inesperado:', err.message);
    sendLog(`[CAL-CAP] Error inesperado: ${err.message}`, 'ERROR');
    console.error('[CAL-CAP] Stack:', err.stack);
    return { success: true, data: [] };
  }
});

// Handler para obtener las hojas de un archivo de capacitaciones
ipcMain.handle('get-capacitaciones-sheets', async (event, filePath) => {
  try {
    await fsp.access(filePath);
    const workbook = xlsx.readFile(filePath, { bookSheets: true });
    const sheetPattern = /Matriz Cap\.\s*\d{4}/i;
    const relevantSheets = workbook.SheetNames.filter(name => sheetPattern.test(name));
    sendLog(`[MAIN] Hojas encontradas para capacitaciones en ${filePath}: ${relevantSheets.join(', ')}`, 'INFO');
    return { success: true, sheets: relevantSheets };
  } catch (error) {
    sendLog(`[MAIN] Error al leer las hojas del archivo ${filePath}: ${error.message}`, 'ERROR');
    return { success: false, error: error.message };
  }
});

// Manejador para actualizar el archivo de capacitaciones
ipcMain.handle('update-capacitaciones-excel', async (event, { filePath, capacitacionesData, sheetName: requestedSheetName, clearBeforeSave = true, startRow = 7 }) => {
  try {
    sendLog(`[UPDATE-CAP][MAIN] === INICIO ESCRITURA DE CAPACITACIONES ===`, 'INFO');
    sendLog(`[UPDATE-CAP][MAIN] Archivo: ${filePath}`, 'INFO');
    sendLog(`[UPDATE-CAP][MAIN] Hoja solicitada: ${requestedSheetName || 'AUTO'}`, 'INFO');
    sendLog(`[UPDATE-CAP][MAIN] Datos a escribir: ${capacitacionesData.length} capacitaciones`, 'INFO');
    sendLog(`[UPDATE-CAP][MAIN] startRow: ${startRow}`, 'INFO');
    sendLog(`[UPDATE-CAP][MAIN] clearBeforeSave: ${clearBeforeSave}`, 'INFO');

    // 📊 LOG QUIRÚRGICO: Mostrar CADA dato que se va a escribir
    sendLog(`[UPDATE-CAP][DEBUG] === DATOS DE ENTRADA (CAPACITACIONES) ===`, 'DEBUG');
    capacitacionesData.forEach((cap, idx) => {
      sendLog(`[UPDATE-CAP][DEBUG] [${idx}] nombre="${cap.nombre}", tipo="${cap.tipo}", fecha="${cap.fechaProgramada}", instructor="${cap.instructor}", duracion="${cap.duracion}", estado="${cap.estado}"`, 'DEBUG');
    });

    const workbook = new ExcelJS.Workbook();
    // Cargar como buffer evita el bug de ExcelJS donde readFile() devuelve 0 worksheets
    // con ciertos archivos .xlsx/.xlsm generados por otras librerías (ej. SheetJS)
    const fileBuffer = await fsp.readFile(filePath);
    await workbook.xlsx.load(fileBuffer);

    sendLog(`[UPDATE-CAP][MAIN] Worksheets encontradas por ExcelJS: ${workbook.worksheets.map(ws => ws.name).join(', ') || '(ninguna)'}`, 'INFO');

    let sheetName = requestedSheetName;
    let worksheet = sheetName ? workbook.getWorksheet(sheetName) : null;

    // Búsqueda tolerante por espacios extra
    if (!worksheet && sheetName) {
        const tolerantSheet = workbook.worksheets.find(ws => ws.name.trim() === sheetName.trim());
        if (tolerantSheet) {
            worksheet = tolerantSheet;
            sheetName = worksheet.name;
            sendLog(`[WARN] Hoja encontrada con búsqueda tolerante: '${sheetName}'`, 'WARN');
        }
    }

    // Búsqueda por año actual si todavía no encontramos la hoja
    if (!worksheet) {
        if (sheetName) sendLog(`[WARN] Hoja '${sheetName}' no encontrada. Buscando alternativa por año.`, 'WARN');
        const currentYear = new Date().getFullYear().toString();
        const matrixPatternCurrent = new RegExp(`Matriz Cap\\.\\s*${currentYear}`, 'i');
        const foundSheet = workbook.worksheets.find(ws => matrixPatternCurrent.test(ws.name));
        if (foundSheet) {
            worksheet = foundSheet;
            sheetName = worksheet.name;
            sendLog(`[INFO] Alternativa encontrada por año actual: '${sheetName}'`, 'INFO');
        } else if (workbook.worksheets.length > 0) {
            worksheet = workbook.worksheets[0];
            sheetName = worksheet.name;
            sendLog(`[WARN] Usando primera hoja disponible como fallback: '${sheetName}'`, 'WARN');
        }
    }

    if (!worksheet) {
      throw new Error(`No se pudo encontrar ninguna hoja de trabajo válida para escribir en el archivo.`);
    }

    sendLog(`[UPDATE-CAP][MAIN] Hoja seleccionada: ${sheetName}`, 'INFO');
    sendLog(`[UPDATE-CAP][MAIN] Filas actuales en la hoja: ${worksheet.rowCount}`, 'INFO');

    // 📊 LOG QUIRÚRGICO: Mostrar estado ANTES de limpiar
    sendLog(`[UPDATE-CAP][DEBUG] === ESTADO ANTES DE LIMPIEZA ===`, 'DEBUG');
    for (let i = startRow; i <= Math.min(startRow + 10, worksheet.rowCount); i++) {
      const row = worksheet.getRow(i);
      sendLog(`[UPDATE-CAP][DEBUG] Fila ${i}: B="${row.getCell(2).value}", C="${row.getCell(3).value}", D="${row.getCell(4).value}"`, 'DEBUG');
    }

    // --- LÓGICA CLAVE PARA EVITAR DUPLICADOS ---
    // Si se solicita limpiar, borramos todas las filas desde startRow hasta el final
    if (clearBeforeSave) {
        const lastRowNumber = worksheet.rowCount;
        let deletedCount = 0;
        // Borra las filas en orden inverso para no afectar los índices
        for (let i = lastRowNumber; i >= startRow; i--) {
            const row = worksheet.getRow(i);
            const cellB = row.getCell(2).value;
            // No borrar la fila de "Total capacitaciones programadas" ni las filas después de ella
            if (cellB && typeof cellB === 'string' && cellB.includes('Total capacitaciones programadas')) {
                // Encontramos la fila de total, dejar de borrar desde aquí hacia abajo
                sendLog(`[UPDATE-CAP][DEBUG] Deteniendo limpieza en fila ${i} (encontrado 'Total capacitaciones programadas')`, 'DEBUG');
                break;
            }
            // Eliminar la fila si está dentro del rango de datos
            worksheet.spliceRows(i, 1);
            deletedCount++;
        }
        sendLog(`[UPDATE-CAP][MAIN] Limpiadas ${deletedCount} filas desde la fila ${startRow} hasta antes de 'Total capacitaciones programadas'.`, 'INFO');
    } else {
        // Si no se limpia, encontrar la fila de "Total capacitaciones programadas" y limpiar solo hasta allí
        const totalRowCount = worksheet.lastRow ? worksheet.lastRow.number : startRow;
        let endCleanRow = -1;
        for (let i = startRow; i <= totalRowCount; i++) {
            const row = worksheet.getRow(i);
            const cellB = row.getCell(2).value;
            if (cellB && typeof cellB === 'string' && cellB.includes('Total capacitaciones programadas')) {
                endCleanRow = i - 1;
                break;
            }
        }
        if (endCleanRow !== -1) {
            for (let i = startRow; i <= endCleanRow; i++) {
                const row = worksheet.getRow(i);
                row.values = [];
            }
            sendLog(`[UPDATE-CAP][MAIN] Limpiadas filas desde ${startRow} hasta ${endCleanRow} (sin borrar estructura)`, 'INFO');
        }
    }

    // 📊 LOG QUIRÚRGICO: Mostrar estado DESPUÉS de limpiar
    sendLog(`[UPDATE-CAP][DEBUG] === ESTADO DESPUÉS DE LIMPIEZA ===`, 'DEBUG');
    sendLog(`[UPDATE-CAP][DEBUG] Filas restantes: ${worksheet.rowCount}`, 'DEBUG');
    for (let i = startRow; i <= Math.min(startRow + 5, worksheet.rowCount); i++) {
      const row = worksheet.getRow(i);
      sendLog(`[UPDATE-CAP][DEBUG] Fila ${i}: B="${row.getCell(2).value}", C="${row.getCell(3).value}", D="${row.getCell(4).value}"`, 'DEBUG');
    }

    // Filtrar datos inválidos antes de procesarlos
    const validCapacitaciones = capacitacionesData.filter(cap => {
      return cap &&
             typeof cap === 'object' &&
             cap.nombre !== undefined &&
             cap.nombre !== null &&
             cap.nombre !== '' &&
             typeof cap.nombre === 'string';
    });

    sendLog(`[UPDATE-CAP][DEBUG] Capacitaciones válidas después de filtrar: ${validCapacitaciones.length}`, 'DEBUG');

    // 📊 LOG QUIRÚRGICO: Mostrar DÓNDE se va a escribir cada dato
    sendLog(`[UPDATE-CAP][DEBUG] === ESCRITURA DE DATOS EN EXCEL ===`, 'DEBUG');
    
    // Escribir nuevos datos
    validCapacitaciones.forEach((capacitacion, index) => {
      const rowIndex = startRow + index;
      const row = worksheet.getRow(rowIndex);

      // Valores ANTES de escribir
      const oldB = row.getCell(2).value;
      const oldC = row.getCell(3).value;
      const oldD = row.getCell(4).value;

      row.getCell(2).value = capacitacion.nombre; // B
      row.getCell(3).value = capacitacion.tipo.toUpperCase(); // C

      // --- CORRECCIÓN CLAVE PARA LA FECHA ---
      if (capacitacion.fechaProgramada && capacitacion.fechaProgramada !== 'No especificada') {
          // Descomponer la fecha para crearla sin ajuste de zona horaria
          const dateParts = capacitacion.fechaProgramada.split('-'); // [YYYY, MM, DD]
          const year = parseInt(dateParts[0]);
          const month = parseInt(dateParts[1]) - 1; // Los meses en JS son 0-11
          const day = parseInt(dateParts[2]);

          // Crear la fecha en UTC para evitar problemas de zona horaria
          const date = new Date(Date.UTC(year, month, day));

          row.getCell(4).value = date;
      } else {
          row.getCell(4).value = null;
      }

      row.getCell(7).value = capacitacion.instructor; // G
      row.getCell(8).value = parseInt(capacitacion.duracion.replace(' Horas', '')) || 0; // H
      row.getCell(9).value = capacitacion.estado === 'completed' ? 'Ejecutado' : 'Pendiente'; // I

      // Formatear la celda de fecha
      if (row.getCell(4).value) {
        row.getCell(4).numFmt = 'dd/mm/yyyy';
      }

      // 📊 LOG QUIRÚRGICO: Confirmar escritura
      sendLog(`[UPDATE-CAP][DEBUG] [Fila ${rowIndex}] ESCRITO: B="${capacitacion.nombre}", C="${capacitacion.tipo.toUpperCase()}", D="${capacitacion.fechaProgramada}", G="${capacitacion.instructor}", H="${capacitacion.duracion}", I="${capacitacion.estado}"`, 'DEBUG');
    });

    sendLog(`[UPDATE-CAP][DEBUG] === RESUMEN DE ESCRITURA ===`, 'DEBUG');
    sendLog(`[UPDATE-CAP][DEBUG] Total capacitaciones escritas: ${validCapacitaciones.length}`, 'DEBUG');
    sendLog(`[UPDATE-CAP][DEBUG] Última fila ocupada: ${startRow + validCapacitaciones.length - 1}`, 'DEBUG');

    await workbook.xlsx.writeFile(filePath);
    sendLog(`[UPDATE-CAP][MAIN] Archivo de capacitaciones actualizado en hoja '${sheetName}' exitosamente.`, 'INFO');
    
    // 📊 VERIFICACIÓN POST-ESCRITURA
    sendLog(`[UPDATE-CAP][DEBUG] === VERIFICACIÓN POST-ESCRITURA ===`, 'DEBUG');
    const verifyWorkbook = new ExcelJS.Workbook();
    await verifyWorkbook.xlsx.readFile(filePath);
    const verifyWorksheet = verifyWorkbook.getWorksheet(sheetName);
    for (let i = startRow; i <= Math.min(startRow + 5, verifyWorksheet.rowCount); i++) {
      const row = verifyWorksheet.getRow(i);
      sendLog(`[UPDATE-CAP][DEBUG] [VERIFICACIÓN] Fila ${i}: B="${row.getCell(2).value}", C="${row.getCell(3).value}", D="${row.getCell(4).value}"`, 'DEBUG');
    }

    return { success: true };

  } catch (error) {
    sendLog(`[UPDATE-CAP][ERROR] Error al actualizar el archivo de capacitaciones: ${error.message}`, 'ERROR');
    sendLog(`[UPDATE-CAP][ERROR] Stack: ${error.stack}`, 'ERROR');
    return { success: false, error: error.message };
  }
});

  // --- Handler para duplicar hoja de capacitaciones (Nuevo Periodo) ---
  ipcMain.handle('duplicate-capacitaciones-sheet', async (event, { filePath, currentSheetName, newYear }) => {
    console.log(`[MAIN] Duplicando hoja de capacitaciones. Archivo: ${filePath}, Origen: ${currentSheetName}, Nuevo Año: ${newYear}`);
    
    // Verificar extensión del archivo
    const fileExt = require('path').extname(filePath).toLowerCase();
    if (fileExt !== '.xlsx') {
        console.error(`[MAIN] Error: Formato de archivo no soportado. Solo se permiten archivos .xlsx. Archivo actual: ${filePath}`);
        return { 
            success: false, 
            error: `Formato de archivo no soportado. La función solo trabaja con archivos .xlsx. Archivo actual: ${filePath}. Por favor convierte el archivo a formato .xlsx`
        };
    }
    
    try {
      // Verificar que el archivo exista
      try {
        await fsp.access(filePath);
      } catch (error) {
        return { success: false, error: 'El archivo no existe' };
      }

      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.readFile(filePath);

      // Debug: Mostrar información del workbook
      console.log(`[MAIN] Workbook cargado. Total de hojas: ${workbook.worksheets.length}`);
      console.log(`[MAIN] Hojas: ${workbook.worksheets.map(ws => ws.name).join(', ')}`);

      // Búsqueda flexible de la hoja origen (case-insensitive y trim)
      let sourceSheet = workbook.getWorksheet(currentSheetName);

      // Si no encuentra exacta, buscar de forma flexible
      if (!sourceSheet) {
          const normalizedSearchName = currentSheetName.trim().toLowerCase();
          sourceSheet = workbook.worksheets.find(ws =>
              ws.name.trim().toLowerCase() === normalizedSearchName
          );
      }

      if (!sourceSheet) {
          // Listar hojas disponibles para debug
          const availableSheets = workbook.worksheets.map(ws => ws.name).join(', ');
          console.error(`[MAIN] Hoja no encontrada. Hojas disponibles: ${availableSheets}`);
          return { success: false, error: `No se encontró la hoja origen: ${currentSheetName}. Hojas disponibles: ${availableSheets}` };
      }

      // Determinar nombre de la nueva hoja
      // Intentar mantener el formato "Matriz Cap. YYYY"
      let newSheetName = `Matriz Cap. ${newYear}`;

      // Si el nombre origen no sigue el patrón estándar, intentar adaptarlo o usar el estándar
      if (!currentSheetName.includes('Matriz Cap.')) {
          // Si tiene el año viejo, reemplazarlo
          const sourceYearMatch = currentSheetName.match(/\d{4}/);
          if (sourceYearMatch) {
              newSheetName = currentSheetName.replace(sourceYearMatch[0], newYear);
          }
      }

      if (workbook.getWorksheet(newSheetName)) {
        return { success: false, error: `La hoja destino ya existe: ${newSheetName}` };
      }

      // Crear la nueva hoja
      const newSheet = workbook.addWorksheet(newSheetName);

      console.log(`[MAIN] Copiando contenido de ${currentSheetName} a ${newSheetName}...`);

      // Copiar configuración de página y vistas
      newSheet.pageSetup = sourceSheet.pageSetup;
      newSheet.views = sourceSheet.views;

      // Copiar columnas (ancho, etc)
      if (sourceSheet.columns) {
          newSheet.columns = sourceSheet.columns.map(col => ({ ...col }));
      }

      // Copiar filas y celdas
      sourceSheet.eachRow({ includeEmpty: true }, (row, rowNumber) => {
        const newRow = newSheet.getRow(rowNumber);

        // Copiar altura de fila
        if (row.height) newRow.height = row.height;

        row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
          const newCell = newRow.getCell(colNumber);
          newCell.value = cell.value;
          newCell.style = JSON.parse(JSON.stringify(cell.style)); // Copia profunda de estilos

          // Clonar datos pero LIMPIAR información de ejecución para el nuevo año
          // Suponiendo que las filas de datos empiezan en la fila 7 (según update-capacitaciones-excel startRow=7)
          if (rowNumber >= 7) {
              // Columna D (4): Fecha Programada -> Limpiar o poner fecha futura tentativa? Mejor limpiar.
              // Columna I (9): Estado -> Resetear a pendiente

              if (colNumber === 4) { // Fecha
                  // newCell.value = 'No especificada'; // O dejar vacío
                  // Si queremos mantener la estructura pero sin fechas viejas:
                  newCell.value = null;
              }
              if (colNumber === 9) { // Estado (columna I)
                  // Resetear visualmente si hay texto
                  if (typeof newCell.value === 'string') {
                      newCell.value = 'Pendiente'; // O valor por defecto
                  }
              }
              // Columna de Ejecutado/Realizado si existe (asumimos lógica genérica de limpieza)
          }
        });
        newRow.commit();
      });

      // Copiar celdas combinadas (Merges)
      // ExcelJS no itera merges fácilmente, hay que acceder a `model` o `_merges` (interno) o iterar.
      // Una forma segura es ver las celdas maestras de los merges.
      // Nota: model.merges devuelve rangos ['A1:B2', ...]
      if (sourceSheet.model && sourceSheet.model.merges) {
          sourceSheet.model.merges.forEach(mergeRange => {
              try {
                  newSheet.mergeCells(mergeRange);
              } catch (e) {
                  console.warn(`[MAIN] No se pudo fusionar celdas ${mergeRange} en nueva hoja: ${e.message}`);
              }
          });
      }

      // Guardar archivo
      await workbook.xlsx.writeFile(filePath);
      console.log(`[MAIN] Hoja duplicada exitosamente: ${newSheetName}`);

      return { success: true, newSheetName };

    } catch (error) {
      console.error('[MAIN] Error crítico al duplicar hoja:', error);
      return { success: false, error: error.message };
    }
  });

  // ============================================================================
  // 📊 HANDLER DE AUDITORÍA QUIRÚRGICA - Para depurar contenido de Excel
  // ============================================================================
  ipcMain.handle('audit-excel-content', async (event, { filePath, sheetName: requestedSheetName }) => {
    try {
      sendLog(`[AUDIT][MAIN] === INICIO AUDITORÍA DE EXCEL ===`, 'INFO');
      sendLog(`[AUDIT][MAIN] Archivo: ${filePath}`, 'INFO');
      sendLog(`[AUDIT][MAIN] Hoja solicitada: ${requestedSheetName || 'AUTO'}`, 'INFO');

      await fsp.access(filePath);
      const workbook = xlsx.readFile(filePath);

      // 1. Listar todas las hojas disponibles
      sendLog(`[AUDIT][MAIN] Hojas disponibles en el archivo:`, 'INFO');
      workbook.SheetNames.forEach((name, idx) => {
        sendLog(`[AUDIT][MAIN]   [${idx}] ${name}`, 'INFO');
      });

      // 2. Determinar qué hoja usar
      let sheetName = requestedSheetName;
      if (!sheetName || !workbook.SheetNames.includes(sheetName)) {
        if(sheetName) sendLog(`[AUDIT][WARN] Hoja '${sheetName}' no encontrada, buscando alternativa...`, 'WARN');

        const currentYear = new Date().getFullYear().toString();
        const matrixPatternCurrent = new RegExp(`Matriz Cap\\.\\s*${currentYear}`, 'i');
        sheetName = workbook.SheetNames.find(name => matrixPatternCurrent.test(name));

        if (!sheetName) {
          for (let year = parseInt(currentYear); year >= 2017; year--) {
            const pattern = new RegExp(`Matriz Cap\\.\\s*${year}`, 'i');
            sheetName = workbook.SheetNames.find(name => pattern.test(name));
            if (sheetName) {
              sendLog(`[AUDIT][MAIN] Hoja encontrada por año: ${sheetName}`, 'INFO');
              break;
            }
          }
        }
        if (!sheetName) {
          sheetName = workbook.SheetNames[0];
          sendLog(`[AUDIT][WARN] Usando primera hoja: ${sheetName}`, 'WARN');
        }
      }

      sendLog(`[AUDIT][MAIN] Hoja seleccionada: ${sheetName}`, 'INFO');
      const worksheet = workbook.Sheets[sheetName];

      if (!worksheet || !worksheet['!ref']) {
        sendLog(`[AUDIT][ERROR] La hoja '${sheetName}' está vacía o no tiene rango válido`, 'ERROR');
        return { success: false, error: 'Hoja vacía' };
      }

      // 3. Mostrar rango de la hoja
      sendLog(`[AUDIT][MAIN] Rango de la hoja (!ref): ${worksheet['!ref']}`, 'INFO');

      // 4. Leer TODOS los datos como matriz
      const allData = xlsx.utils.sheet_to_json(worksheet, { header: 1, raw: false, defval: '<<EMPTY>>' });
      sendLog(`[AUDIT][MAIN] Total de filas leídas: ${allData.length}`, 'INFO');

      // 5. Mostrar las primeras 20 filas COMPLETAS (auditoría quirúrgica)
      sendLog(`[AUDIT][MAIN] === CONTENIDO DE FILAS (Primeras 20 filas) ===`, 'INFO');
      for (let i = 0; i < Math.min(20, allData.length); i++) {
        const row = allData[i];
        const rowStr = row.map((cell, colIdx) => {
          const colLetter = String.fromCharCode(65 + colIdx); // A, B, C...
          return `${colLetter}${i+1}="${cell}"`;
        }).join(' | ');
        sendLog(`[AUDIT][MAIN] Fila ${i+1}: ${rowStr}`, 'INFO');
      }

      // 6. Mostrar análisis de encabezados (buscar fila con meses)
      sendLog(`[AUDIT][MAIN] === ANÁLISIS DE ENCABEZADOS ===`, 'INFO');
      const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
      let headerRowIndex = -1;

      for (let i = 0; i < Math.min(15, allData.length); i++) {
        const row = allData[i];
        const rowText = row.join(' ').toLowerCase();
        const monthCount = months.filter(m => rowText.includes(m)).length;

        if (monthCount >= 6) {
          headerRowIndex = i;
          sendLog(`[AUDIT][MAIN] Fila de encabezados encontrada en índice ${i} (fila ${i+1})`, 'INFO');
          sendLog(`[AUDIT][MAIN] Encabezados detectados:`, 'INFO');

          row.forEach((cell, colIdx) => {
            const colLetter = String.fromCharCode(65 + colIdx);
            sendLog(`[AUDIT][MAIN]   Columna ${colLetter} (${colIdx}): "${cell}"`, 'INFO');
          });
          break;
        }
      }

      if (headerRowIndex === -1) {
        sendLog(`[AUDIT][WARN] No se encontró fila de encabezados con meses`, 'WARN');
      }

      // 7. Mostrar análisis de datos (filas después de encabezados)
      if (headerRowIndex !== -1) {
        sendLog(`[AUDIT][MAIN] === MUESTRA DE DATOS (Filas ${headerRowIndex+2} a ${headerRowIndex+6}) ===`, 'INFO');
        for (let i = headerRowIndex + 1; i < Math.min(headerRowIndex + 6, allData.length); i++) {
          const row = allData[i];
          sendLog(`[AUDIT][MAIN] Fila ${i+1} (dato):`, 'INFO');
          sendLog(`[AUDIT][MAIN]   A${i+1} (Índice): "${row[0]}"`, 'INFO');
          sendLog(`[AUDIT][MAIN]   B${i+1} (Nombre): "${row[1]}"`, 'INFO');
          sendLog(`[AUDIT][MAIN]   C${i+1} (Tipo): "${row[2]}"`, 'INFO');
          sendLog(`[AUDIT][MAIN]   D${i+1} (Fecha): "${row[3]}"`, 'INFO');
          sendLog(`[AUDIT][MAIN]   G${i+1} (Instructor): "${row[6]}"`, 'INFO');
          sendLog(`[AUDIT][MAIN]   H${i+1} (Duración): "${row[7]}"`, 'INFO');
          sendLog(`[AUDIT][MAIN]   I${i+1} (Estado): "${row[8]}"`, 'INFO');
        }
      }

      // 8. Mostrar totales y estructura
      sendLog(`[AUDIT][MAIN] === ESTRUCTURA DEL ARCHIVO ===`, 'INFO');
      sendLog(`[AUDIT][MAIN] Total filas: ${allData.length}`, 'INFO');
      sendLog(`[AUDIT][MAIN] Última fila con contenido: ${allData.filter(r => r.some(c => c !== '<<EMPTY>>')).length}`, 'INFO');

      // 9. Buscar filas especiales
      for (let i = 0; i < allData.length; i++) {
        const row = allData[i];
        const rowText = row.join(' ').toLowerCase();
        if (rowText.includes('total') || rowText.includes('programada')) {
          sendLog(`[AUDIT][MAIN] Fila especial encontrada en índice ${i} (fila ${i+1}): "${row[1] || row[0]}"`, 'INFO');
        }
      }

      sendLog(`[AUDIT][MAIN] === FIN AUDITORÍA DE EXCEL ===`, 'INFO');

      return {
        success: true,
        audit: {
          filePath,
          sheetName,
          totalRows: allData.length,
          headerRowIndex,
          sampleRows: allData.slice(0, 20),
          allData // Devolver TODO para análisis en frontend si es necesario
        }
      };
    } catch (error) {
      sendLog(`[AUDIT][ERROR] Error en auditoría: ${error.message}`, 'ERROR');
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('init-excel', async (event, { filePath, sheetName: requestedSheetName }) => {
  try {
    sendLog(`[MAIN] Inicializando archivo Excel: ${filePath}`, 'INFO');
    if (requestedSheetName) {
      sendLog(`[MAIN] Hoja solicitada explícitamente: ${requestedSheetName}`, 'INFO');
    }

    await fsp.access(filePath);
    const workbook = xlsx.readFile(filePath);
    let sheetName = requestedSheetName;

    if (!sheetName || !workbook.SheetNames.includes(sheetName)) {
      if(sheetName) sendLog(`[WARN] La hoja solicitada '${sheetName}' no se encontró. Buscando una alternativa.`, 'WARN');

      const currentYear = new Date().getFullYear().toString();
      const matrixPatternCurrent = new RegExp(`Matriz Cap\\.\\s*${currentYear}`, 'i');
      sheetName = workbook.SheetNames.find(name => matrixPatternCurrent.test(name));

      if (!sheetName) {
        for (let year = parseInt(currentYear); year >= 2017; year--) {
          const pattern = new RegExp(`Matriz Cap\\.\\s*${year}`, 'i');
          sheetName = workbook.SheetNames.find(name => pattern.test(name));
          if (sheetName) break;
        }
      }
      if (!sheetName) {
        sheetName = workbook.SheetNames[0];
      }
    }

    if (!sheetName) {
      throw new Error('No se encontró ninguna hoja en el archivo Excel');
    }

    sendLog(`[DEBUG] Hoja seleccionada para la lectura: ${sheetName}`);
    const worksheet = workbook.Sheets[sheetName];

    if (!worksheet || !worksheet['!ref']) {
      sendLog(`[WARN] La hoja '${sheetName}' parece estar vacía.`);
      return { success: true, data: { processedData: [], headers: [] } };
    }

    const allData = xlsx.utils.sheet_to_json(worksheet, { header: 1, raw: false, defval: null });
    const headers = allData[5] || []; // Asumiendo que los encabezados están en la fila 6 (índice 5)
    const processedData = allData;

    // 📊 LOG QUIRÚRGICO: Mostrar qué se está leyendo
    sendLog(`[INIT-EXCEL][DEBUG] === CONTENIDO DEL EXCEL (Hoja: ${sheetName}) ===`, 'DEBUG');
    sendLog(`[INIT-EXCEL][DEBUG] Total filas: ${allData.length}`, 'DEBUG');
    sendLog(`[INIT-EXCEL][DEBUG] Encabezados (fila 6): ${JSON.stringify(headers)}`, 'DEBUG');

    // Mostrar primeras 10 filas de datos
    for (let i = 0; i < Math.min(10, allData.length); i++) {
      const row = allData[i];
      sendLog(`[INIT-EXCEL][DEBUG] Fila ${i+1}: [A="${row[0]}", B="${row[1]}", C="${row[2]}", D="${row[3]}", G="${row[6]}", H="${row[7]}", I="${row[8]}"]`, 'DEBUG');
    }

    sendLog(`[MAIN] Archivo Excel procesado. Hoja: ${sheetName}, Filas leídas: ${allData.length}`, 'INFO');

    return {
      success: true,
      data: {
        processedData,
        headers,
        sheetName: sheetName // Devolver el nombre de la hoja utilizada
      }
    };
  } catch (error) {
    sendLog(`[MAIN] Error al inicializar el archivo Excel: ${error.message}`, 'ERROR');
    return { success: false, error: error.message };
  }
});

// Manejador específico para leer datos del presupuesto - encabezados en fila 9, datos desde fila 10
ipcMain.handle('readPresupuestoData', async (event, filePath) => {
  try {
    sendLog(`[MAIN] Leyendo datos de presupuesto desde: ${filePath}`, 'INFO');

    // Verificar que el archivo existe
    await fsp.access(filePath);

    // Leer el archivo Excel
    const workbook = xlsx.readFile(filePath);

    // Obtener la primera hoja (podríamos mejorar esta lógica si es necesario)
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];

    if (!worksheet || !worksheet['!ref']) {
      sendLog(`[WARN] La hoja '${sheetName}' parece estar vacía.`, 'WARN');
      return { success: true, data: { processedData: [], headers: [], formulaCells: [] } };
    }

        // --- INICIO DE LA CORRECCIÓN ---
    // La detección automática del rango ('!ref') no es fiable después de guardar con exceljs.
    // Forzamos el rango para que siempre empiece en A1 y termine en la columna R,
    // pero respetando la última fila detectada por la librería.
    const originalRange = xlsx.utils.decode_range(worksheet['!ref']);
    const correctedRange = {
      s: { c: 0, r: 0 }, // Empezar en la columna A (0) y fila 1 (0)
      e: { c: 17, r: originalRange.e.r } // Terminar en la columna R (17) y la última fila detectada
    };
    const correctedRangeStr = xlsx.utils.encode_range(correctedRange);
    sendLog(`[DEBUG] readPresupuestoData - Rango original: ${worksheet['!ref']}, Rango corregido: ${correctedRangeStr}`, 'DEBUG');
    // --- FIN DE LA CORRECCIÓN ---

    // Obtener todos los datos de la hoja usando el rango corregido
const allData = xlsx.utils.sheet_to_json(worksheet, {
            header: 1,
            raw: true,
            defval: null,
            range: correctedRangeStr
        });

    // Extraer encabezados de la fila 9 (índice 8) y datos desde la fila 10 (índice 9 en adelante)
    const headers = allData[8] || []; // Fila 9 para encabezados (índice 8)
    const dataStartIndex = 9; // Datos empiezan desde fila 10 (índice 9)
    const rawData = allData.slice(dataStartIndex); // Datos desde fila 10 hasta el final

    // Mapeo de encabezados a propiedades esperadas por el frontend
    const headerMapping = {
      'id': [0, 'A'],                    // Índice 0, Columna A - ID
      'detalle': [2, 'C'],               // Índice 2, Columna C - Detalle
      'asignacion': [3, 'D'],            // Índice 3, Columna D - Asignación
      'ejecutado_acumulado': [4, 'E'],   // Índice 4, Columna E - Ejecutado Acumulado
      'porcentaje_ejecutado': [5, 'F'],  // Índice 5, Columna F - % Ejecutado
      'enero': [6, 'G'],                 // Índice 6, Columna G - Enero
      'febrero': [7, 'H'],               // Índice 7, Columna H - Febrero
      'marzo': [8, 'I'],                 // Índice 8, Columna I - Marzo
      'abril': [9, 'J'],                 // Índice 9, Columna J - Abril
      'mayo': [10, 'K'],                // Índice 10, Columna K - Mayo
      'junio': [11, 'L'],               // Índice 11, Columna L - Junio
      'julio': [12, 'M'],               // Índice 12, Columna M - Julio
      'agosto': [13, 'N'],              // Índice 13, Columna N - Agosto
      'septiembre': [14, 'O'],          // Índice 14, Columna O - Septiembre
      'octubre': [15, 'P'],             // Índice 15, Columna P - Octubre
      'noviembre': [16, 'Q'],           // Índice 16, Columna Q - Noviembre
      'diciembre': [17, 'R']            // Índice 17, Columna R - Diciembre
    };

    // Log de información del archivo y mapeo
    sendLog(`[DEBUG] readPresupuestoData - Hoja: ${sheetName}, Rango de datos: ${worksheet['!ref']}`, 'DEBUG');
    sendLog(`[DEBUG] readPresupuestoData - Encabezados encontrados: ${JSON.stringify(headers)}`, 'DEBUG');
    sendLog(`[DEBUG] readPresupuestoData - Total de filas de datos: ${rawData.length}`, 'DEBUG');
    sendLog(`[DEBUG] readPresupuestoData - Mapeo de columnas: ${JSON.stringify(headerMapping)}`, 'DEBUG');

    // Procesar los datos mapeando cada encabezado a su propiedad correspondiente
    let processedData = [];
    const numericFields = ['asignacion', 'ejecutado_acumulado', 'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
                           'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    // Mantener acumuladores para cálculos de TOTAL AÑO
    const totalAccumulators = {
      asignacion: 0,
      ejecutado_acumulado: 0,
      enero: 0, febrero: 0, marzo: 0, abril: 0, mayo: 0, junio: 0,
      julio: 0, agosto: 0, septiembre: 0, octubre: 0, noviembre: 0, diciembre: 0
    };

    for (let i = 0; i < rawData.length; i++) {
      const row = rawData[i];
      sendLog(`[DEBUG] readPresupuestoData - Procesando fila ${i + dataStartIndex + 1}: ${JSON.stringify(row)}`, 'DEBUG');

      // Verificar si la fila contiene texto especial como "TOTAL AÑO" o "ANALISIS PRESUPUESTAL"
      const firstCell = row[0]; // Primera columna (ID)

      // Verificar también en la columna B en caso de celdas unificadas
      const secondCell = row[1]; // Segunda columna (B) - podría contener "TOTAL AÑO" si la celda A-B está unificada

      // Si encontramos "TOTAL AÑO" en cualquier celda de la fila (A o B), creamos la fila TOTAL AÑO con los totales acumulados
      if ((typeof firstCell === 'string' && firstCell.includes('TOTAL AÑO')) ||
          (typeof secondCell === 'string' && secondCell.includes('TOTAL AÑO'))) {
function toNumericValue(value) {
                    if (!value || value === 0) return 0;
                    const num = typeof value === 'number' ? value : parseFloat(value);
                    return isNaN(num) ? 0 : num;
                }

                const obj = {
                    id: typeof firstCell === 'string' && firstCell.includes('TOTAL AÑO') ? firstCell :
                        typeof secondCell === 'string' && secondCell.includes('TOTAL AÑO') ? secondCell : 'TOTAL AÑO',
                    detalle: 'TOTAL AÑO',
                    asignacion: toNumericValue(totalAccumulators.asignacion),
                    ejecutado_acumulado: toNumericValue(totalAccumulators.ejecutado_acumulado),
                    porcentaje_ejecutado: totalAccumulators.asignacion > 0
                        ? ((totalAccumulators.ejecutado_acumulado / totalAccumulators.asignacion) * 100).toFixed(2) + '%'
                        : '0,00%',
                    enero: toNumericValue(totalAccumulators.enero),
                    febrero: toNumericValue(totalAccumulators.febrero),
                    marzo: toNumericValue(totalAccumulators.marzo),
                    abril: toNumericValue(totalAccumulators.abril),
                    mayo: toNumericValue(totalAccumulators.mayo),
                    junio: toNumericValue(totalAccumulators.junio),
                    julio: toNumericValue(totalAccumulators.julio),
                    agosto: toNumericValue(totalAccumulators.agosto),
                    septiembre: toNumericValue(totalAccumulators.septiembre),
                    octubre: toNumericValue(totalAccumulators.octubre),
                    noviembre: toNumericValue(totalAccumulators.noviembre),
                    diciembre: toNumericValue(totalAccumulators.diciembre)
                };
        processedData.push(obj);
        sendLog(`[DEBUG] readPresupuestoData - Detectado TOTAL AÑO en fila ${i + dataStartIndex + 1}, deteniendo lectura`, 'DEBUG');
        break; // Detener el bucle para no incluir filas posteriores
      }

      const obj = {};

      // Mapear cada columna al nombre de propiedad que espera el frontend
      for (const [propName, [indexCol, columnLetter]] of Object.entries(headerMapping)) {
        if (row[indexCol] !== undefined && row[indexCol] !== null) {
          const value = row[indexCol];
          obj[propName] = value; // Asignar el valor original sin conversiones
          sendLog(`[DEBUG] readPresupuestoData - Fila ${i + dataStartIndex + 1}, Columna ${columnLetter}[${indexCol}]: ${propName} = ${value}`, 'DEBUG');

          // Acumular valores numéricos para el TOTAL AÑO si es un campo numérico
          if (numericFields.includes(propName)) {
            let numericValue = value;

            if (typeof value === 'string') {
              // ====================================================================
              // PARSEO PARA FORMATO NUMÉRICO INTERNACIONAL (en-US)
              // Coma (,) como separador de miles, Punto (.) como separador decimal.
              // ====================================================================

              // Paso 1: Limpiar el string
              let cleanValue = value
                .replace(/\$/g, '')      // Quitar símbolo $
                .replace(/\s/g, '')      // Quitar TODOS los espacios
                .replace(/,/g, '');      // Quitar comas (separador de miles)

              // Log para debug
              console.log(`[PARSEO DEBUG] Original: "${value}" -> Limpio (sin $, espacios, comas): "${cleanValue}"`);

              // Paso 2: Verificar si es valor vacío
              if (cleanValue === '' || cleanValue === '-') {
                numericValue = 0;
                console.log(`[PARSEO DEBUG] Valor vacío detectado o '-', asignando 0`);
              } else {
                // Paso 3: Parsear el valor final. El punto (.) ahora es el separador decimal estándar.
                numericValue = parseFloat(cleanValue) || 0;
                console.log(`[PARSEO DEBUG] Resultado final: ${numericValue}`);
              }
            } else if (typeof value !== 'number') {
              numericValue = 0;
              console.log(`[PARSEO DEBUG] Tipo no válido, asignando 0`);
            }

            // Acumular en totalAccumulators
            totalAccumulators[propName] += numericValue;

            // Eliminamos el log redundante que ya está en la parte de arriba
            // console.log(`[PARSEO DEBUG] ${propName}: "${value}" -> ${numericValue}, Total acumulado: ${totalAccumulators[propName]}`);
          }
        } else {
          // Si no hay valor, asignar un valor por defecto basado en el tipo
          obj[propName] = propName.includes('asignacion') || propName.includes('acumulado') ||
                          propName.includes('enero') || propName.includes('febrero') ||
                          propName.includes('marzo') || propName.includes('abril') ||
                          propName.includes('mayo') || propName.includes('junio') ||
                          propName.includes('julio') || propName.includes('agosto') ||
                          propName.includes('septiembre') || propName.includes('octubre') ||
                          propName.includes('noviembre') || propName.includes('diciembre') ? 0 : '';
          sendLog(`[DEBUG] readPresupuestoData - Fila ${i + dataStartIndex + 1}, Columna ${columnLetter}[${indexCol}]: ${propName} = valor por defecto`, 'DEBUG');
        }
      }

      // Si la primera o segunda celda contiene texto especial (pero no TOTAL AÑO), preservarlo
      if (typeof firstCell === 'string' && (firstCell.includes('ANALISIS'))) {
        obj.id = firstCell;
      } else if (typeof secondCell === 'string' && (secondCell.includes('ANALISIS'))) {
        obj.id = secondCell;
      }

      processedData.push(obj);
    }

    // Filtrar filas especiales o vacías si es necesario para cálculos
    const filteredData = processedData.filter(item => {
      // Excluir filas que contengan texto especial como "TOTAL AÑO" o "ANALISIS PRESUPUESTAL" de los cálculos
      return !(typeof item.detalle === 'string' &&
               (item.detalle.includes('TOTAL') || item.detalle.includes('ANALISIS')));
    });

    sendLog(`[MAIN] Datos de presupuesto procesados. Encabezados: ${headers.length}, Filas de datos: ${processedData.length}, Filas para cálculo: ${filteredData.length}`, 'INFO');
    sendLog(`[DEBUG] readPresupuestoData - Muestra de los primeros 3 datos procesados: ${JSON.stringify(processedData.slice(0, 3))}`, 'DEBUG');

    // Devolver también las celdas de fórmulas (vacío por ahora, pero estructura compatible)
    // En el futuro se podría implementar la detección de fórmulas si es necesario
    const formulaCells = [];

    return {
      success: true,
      data: {
        processedData, // Devolver todos los datos, incluyendo filas especiales para mostrar en tabla
        filteredData,  // Devolver datos filtrados para cálculos
        headers,
        formulaCells,
        rawData,
        sheetName: sheetName
      }
    };
  } catch (error) {
    sendLog(`[MAIN] Error leyendo datos de presupuesto: ${error.message}`, 'ERROR');
    return { success: false, error: error.message };
  }
});

ipcMain.handle('update-excel-cell', async (event, data) => {
  try {
    const { filePath, cellAddress, newValue, sheetName } = data;
    sendLog(`[MAIN] Actualizando celda ${cellAddress} en archivo Excel: ${filePath}`, 'INFO');

    // Verificar que el archivo existe
    await fsp.access(filePath);

    // Leer el archivo Excel
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(filePath);

    // Obtener la hoja específica o la primera hoja
    const worksheet = sheetName ? workbook.getWorksheet(sheetName) : workbook.getWorksheet(1);

    if (!worksheet) {
      throw new Error(`Hoja '${sheetName || '1'}' no encontrada en el archivo Excel`);
    }

    // Actualizar la celda
    const cell = worksheet.getCell(cellAddress);
    cell.value = newValue;

    // Guardar el archivo
    await workbook.xlsx.writeFile(filePath);

    sendLog(`[MAIN] Celda ${cellAddress} actualizada exitosamente`, 'INFO');

    return { success: true, message: `Celda ${cellAddress} actualizada correctamente` };
  } catch (error) {
    sendLog(`[MAIN] Error al actualizar celda en archivo Excel: ${error.message}`, 'ERROR');
    return { success: false, error: error.message };
  }
});

ipcMain.handle('convertExcelToPdf', async (event, filePath) => {
  try {
    sendLog(`[MAIN] Convirtiendo archivo Excel a PDF: ${filePath}`, 'INFO');

    // Verificar que el archivo existe
    await fsp.access(filePath);

    // Para la conversión Excel a PDF, usaríamos un script Python similar al de Word
    let pythonPath;
    try {
      pythonPath = await getPython();
    } catch (pyError) {
      throw new Error('Python no está instalado. Instale Python 3.10-3.12 desde python.org');
    }

    const pythonScriptPath = getPythonScriptPath('convert_xlsx_to_pdf.py');

    // Verificar si el script de conversión existe
    if (!fs.existsSync(pythonScriptPath)) {
      throw new Error(`Script de conversión Excel a PDF no encontrado: ${pythonScriptPath}`);
    }

    // Ejecutar el script de conversión
    const outputPdfPath = filePath.replace(/\.[^/.]+$/, '.pdf');
    const { stdout, stderr } = await execFilePromise(pythonPath, [pythonScriptPath, filePath, outputPdfPath]);

    sendLog(`[MAIN] Archivo Excel convertido a PDF exitosamente: ${outputPdfPath}`, 'INFO');

    return { success: true, pdfPath: outputPdfPath };
  } catch (error) {
    sendLog(`[MAIN] Error al convertir Excel a PDF: ${error.message}`, 'ERROR');
    return { success: false, error: error.message };
  }
});

// 📦481-fix — getDownloadsPath
// Devuelve la ruta de la carpeta Downloads del usuario (donde Electron
// guarda archivos por default si no se especifica otra). Usado por el
// frontend de Reportes de Gestación para guardar PDFs sin requerir
// que el usuario elija carpeta cada vez.
ipcMain.handle('get-downloads-path', async function () {
  try {
    const downloadsPath = app.getPath('downloads');
    return { success: true, path: downloadsPath };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

// 📦 PRINT-INFORME-TO-PDF: Plan B para el informe PRI (gestión de la salud / ausentismo).
// El enfoque anterior usaba window.print() del iframe, pero Chromium tiene
// problemas conocidos para renderizar contenido multipágina dentro de iframes
// anidados (las páginas 2+ no se imprimen). Este handler usa el método
// NATIVO de Electron `webContents.printToPDF()` en un BrowserWindow
// OCULTO, que renderiza TODO el HTML correctamente y devuelve un PDF real.
ipcMain.handle('print-informe-to-pdf', async (event, payload) => {
  let win = null;
  try {
    sendLog('[MAIN][print-informe-to-pdf] Solicitud recibida', 'INFO');
    const { html, targetFolder, filename } = payload || {};

    if (!html || typeof html !== 'string') {
      throw new Error('No se recibió HTML válido para imprimir.');
    }
    if (!targetFolder || !filename) {
      throw new Error('Faltan parámetros: targetFolder y filename son requeridos.');
    }

    // Construir un HTML completo autocontenido con meta charset
    // (Electron necesita un doctype válido para que el motor de rendering
    //  aplique las reglas @page y page-break).
    const fullHtml = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<title>Informe PRI</title>
</head>
<body>
${html}
</body>
</html>`;

    sendLog('[MAIN][print-informe-to-pdf] Creando BrowserWindow oculto…', 'INFO');

    // Crear ventana oculta. NO show:true para no bloquear UI. NO nodeIntegration
    // porque este HTML no necesita Node. sandbox:true para máxima seguridad.
    win = new BrowserWindow({
      show: false,
      width: 1240,
      height: 1754, // A4 a 150 DPI aprox
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        offscreen: false
      }
    });

    // Cargar el HTML como data URL (no escribimos a disco temporal, evita
    // fugas y locks en Windows).
    const dataUrl = 'data:text/html;charset=UTF-8,' + encodeURIComponent(fullHtml);
    await win.loadURL(dataUrl);
    sendLog('[MAIN][print-informe-to-pdf] HTML cargado, esperando render…', 'INFO');

    // Pequeño delay para que webContents termine el primer paint del HTML
    // (sin esto, printToPDF puede capturar antes de que los .report-page
    //  tengan dimensiones finales).
    await new Promise(r => setTimeout(r, 600));

    // 🖨️ Método nativo de Electron: renderiza multipágina correctamente
    // y devuelve un Buffer con los bytes del PDF.
    const pdfBuffer = await win.webContents.printToPDF({
      pageSize: 'A4',
      printBackground: true,
      landscape: false,
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
      preferCSSPageSize: false
    });

    sendLog(`[MAIN][print-informe-to-pdf] PDF generado: ${pdfBuffer.length} bytes`, 'INFO');

    // Asegurar que la carpeta destino existe (Electron corre con cwd variable)
    await fsp.mkdir(targetFolder, { recursive: true });

    const safeFilename = filename.endsWith('.pdf') ? filename : filename + '.pdf';
    const targetPath = path.join(targetFolder, safeFilename);

    await fsp.writeFile(targetPath, pdfBuffer);

    sendLog(`[MAIN][print-informe-to-pdf] PDF guardado en: ${targetPath}`, 'INFO');

    // Cerrar ventana oculta (en finally para garantizar cleanup)
    return { success: true, path: targetPath, sizeBytes: pdfBuffer.length };
  } catch (err) {
    sendLog(`[MAIN][print-informe-to-pdf] Error: ${err.message}`, 'ERROR');
    return { success: false, error: err.message };
  } finally {
    if (win && !win.isDestroyed()) {
      try { win.close(); } catch (e) { /* ignorar errores de cierre */ }
    }
  }
});



ipcMain.handle('get-excel-preview', async (event, rawFilePath) => {
    sendLog(`[MAIN][get-excel-preview] Solicitud recibida para filePath: ${rawFilePath}`, 'INFO');

    // Normalizar ruta (igual que get-word-preview)
    let filePath = typeof rawFilePath === 'string' ? rawFilePath : (rawFilePath?.filePath || '');
    let prev = '';
    while (filePath !== prev) {
        prev = filePath;
        try {
            filePath = decodeURIComponent(filePath);
        } catch (e) {
            break;
        }
    }

    const driveLetterMatch = filePath.match(/^([A-Za-z]):(.*)$/);
    if (driveLetterMatch) {
        filePath = driveLetterMatch[1] + ':' + driveLetterMatch[2];
        filePath = filePath.replace(/\\/g, '\\').replace(/\//g, '\\');
    }

    sendLog(`[MAIN][get-excel-preview] Ruta normalizada: ${filePath}`, 'INFO');

    let tempPdfPath = null;

  try {
    // 1. Verificar que el archivo es accesible
    try {
      await fsp.access(filePath, fs.constants.R_OK);
      sendLog(`[MAIN][get-excel-preview] Archivo XLSX accesible: ${filePath}`, 'DEBUG');
    } catch (accessError) {
      sendLog(`[MAIN][get-excel-preview] Error de acceso al archivo XLSX ${filePath}: ${accessError.message}`, 'ERROR');
      return { success: false, error: `El archivo XLSX no es accesible o no existe: ${filePath}. Error: ${accessError.message}` };
    }

    sendLog(`[MAIN][get-excel-preview] Iniciando conversión de Excel a PDF para: ${filePath}`, 'INFO');

    // 2. Obtener ruta de Python
    let pythonPath;
    try {
      pythonPath = await getPython();
    } catch (pyError) {
      sendLog(`[MAIN][get-excel-preview] Python no disponible: ${pyError.message}`, 'ERROR');
      return { success: false, error: 'Python no está instalado. Instale Python 3.10-3.12 desde python.org' };
    }
    sendLog(`[MAIN][get-excel-preview] Usando Python de: ${pythonPath}`, 'DEBUG');

    // 3. Definir rutas de script y archivo temporal
    const pythonScriptPath = getPythonScriptPath('convert_xlsx_to_pdf.py');
    tempPdfPath = path.join(os.tmpdir(), `preview-${Date.now()}.pdf`);

    // Verificar que el script existe
    if (!fs.existsSync(pythonScriptPath)) {
      sendLog(`[MAIN][get-excel-preview] El script de conversión de Excel no existe: ${pythonScriptPath}`, 'ERROR');
      return { success: false, error: `Script de conversión no encontrado: ${pythonScriptPath}` };
    }

    sendLog(`[MAIN][get-excel-preview] Script de conversión: ${pythonScriptPath}`, 'DEBUG');
    sendLog(`[MAIN][get-excel-preview] Archivo de entrada: ${filePath}`, 'DEBUG');
    sendLog(`[MAIN][get-excel-preview] Archivo de salida temporal: ${tempPdfPath}`, 'DEBUG');

    // 4. Ejecutar el script de conversión
    const { stdout, stderr } = await execFilePromise(pythonPath, [pythonScriptPath, filePath, tempPdfPath]);
    if (stdout) sendLog(`[MAIN][get-excel-preview] Python stdout: ${stdout}`, 'DEBUG');
    if (stderr) sendLog(`[MAIN][get-excel-preview] Python stderr: ${stderr}`, 'WARN');

    sendLog(`[MAIN][get-excel-preview] Conversión a PDF completada exitosamente.`, 'INFO');

    // 5. Leer el PDF generado
    try {
      await fsp.access(tempPdfPath, fs.constants.R_OK);
      sendLog(`[MAIN][get-excel-preview] PDF temporal accesible: ${tempPdfPath}`, 'DEBUG');
    } catch (accessError) {
      sendLog(`[MAIN][get-excel-preview] Error de acceso al PDF temporal ${tempPdfPath}: ${accessError.message}`, 'ERROR');
      return { success: false, error: `El PDF temporal no es accesible o no existe: ${tempPdfPath}. Error: ${accessError.message}` };
    }
    const buffer = await fsp.readFile(tempPdfPath);
    sendLog(`[MAIN][get-excel-preview] PDF temporal leído. Tamaño: ${buffer.length} bytes`, 'INFO');

    return { success: true, data: buffer.toString('base64') };

  } catch (error) {
    if (error.message.includes('no such file')) {
      sendLog(`[MAIN][get-excel-preview] El script de conversión de Excel no existe: ${path.join(__dirname, 'Portear', 'src', 'convert_xlsx_to_pdf.py')}`, 'ERROR');
      return { success: false, error: "No se encontró el script de conversión para archivos Excel. Contacte al administrador." };
    }
    sendLog(`[MAIN][get-excel-preview] Error durante la conversión de Excel a PDF: ${error.message}`, 'ERROR');
    return { success: false, error: error.message };
  } finally {
    // 5. Limpiar el archivo temporal
    if (tempPdfPath && fs.existsSync(tempPdfPath)) {
      try {
        await fsp.unlink(tempPdfPath);
        sendLog(`[MAIN][get-excel-preview] Archivo PDF temporal eliminado: ${tempPdfPath}`, 'INFO');
      } catch (cleanupError) {
        sendLog(`[MAIN][get-excel-preview] Error al eliminar el archivo PDF temporal: ${cleanupError.message}`, 'WARN');
      }
    }
  }
});

ipcMain.handle('get-pdf-preview', async (event, filePath) => {
  sendLog(`[MAIN][get-pdf-preview] Solicitud recibida para filePath: ${filePath}`, 'INFO');
  try {
    // Verificar que el archivo existe y es accesible
    try {
      await fsp.access(filePath, fs.constants.R_OK);
      sendLog(`[MAIN][get-pdf-preview] Archivo accesible: ${filePath}`, 'DEBUG');
    } catch (accessError) {
      sendLog(`[MAIN][get-pdf-preview] Error de acceso al archivo ${filePath}: ${accessError.message}`, 'ERROR');
      return { success: false, error: `El archivo no es accesible o no existe: ${filePath}. Error: ${accessError.message}` };
    }

    const buffer = await fsp.readFile(filePath);
    sendLog(`[MAIN][get-pdf-preview] PDF leído exitosamente. Tamaño: ${buffer.length} bytes`, 'INFO');
    return { success: true, data: buffer.toString('base64') };
  } catch (error) {
    sendLog(`[MAIN][get-pdf-preview] Error al leer el archivo PDF: ${error.message}`, 'ERROR');
    return { success: false, error: error.message };
  }
});

// =============================================================================
// 📦608 — IPC genérico read-file-bytes para @file-viewer (preview de archivos
// Office / PDF / imágenes / etc. sin pasar por LibreOffice). Lee bytes crudos
// del archivo y los retorna como Uint8Array para que el renderer los envuelva
// en un Blob URL y los pase al Web Component <flyfish-file-viewer>.
//
// Validaciones:
//   - Ruta accesible (R_OK)
//   - Extensión dentro de la whitelist de file-viewer
//   - Tamaño máximo 100 MB (configurable vía env KAIR_FV_MAX_BYTES)
// =============================================================================
const KAIR_FV_ALLOWED_EXTS = new Set([
  // Office
  'pdf','docx','docm','dotx','dotm','doc','dot','rtf','odt',
  'xlsx','xltx','xlsm','xlsb','xls','xlt','xltm','csv','tsv','ods','fods','numbers',
  'pptx','pptm','potx','potm','ppsx','ppsm','ppt','odp',
  // Documentos
  'ofd','typ','typst',
  // Imágenes
  'gif','jpg','jpeg','bmp','tiff','tif','png','svg','webp','avif','ico','heic','heif','jxl',
  // Media
  'mp4','webm','m3u8','mp3','wav','ogg','opus','m4a','aac','flac',
  // Texto/código
  'txt','md','markdown','json','xml','yaml','yml','html','htm','css','js','ts','py','java','c','cpp','cs','go','rs','php','rb','swift','kt','sql','sh','bash','log','diff','patch','toml','ini','http','ipynb',
  // Email
  'eml','msg','mbox',
  // Diagramas
  'xmind','drawio','dio','excalidraw','mermaid','mmd','plantuml','puml',
  // Comprimidos
  'zip','7z','rar','tar','gz','tgz','bz2','xz','cab','iso','apk','cbz','cbr',
  // Otros
  'epub','ttf','otf','woff','woff2','sqlite','parquet','dxf','dwg','dwf','gltf','glb','obj','stl','ply','step','stp','iges','igs','ifc','3dm','geojson','kml','gpx'
]);
const KAIR_FV_MAX_BYTES = (() => {
  const env = Number(process.env.KAIR_FV_MAX_BYTES);
  return Number.isFinite(env) && env > 0 ? env : 100 * 1024 * 1024; // 100 MB default
})();

ipcMain.handle('read-file-bytes', async (event, rawFilePath) => {
  sendLog(`[MAIN][read-file-bytes] Solicitud recibida para filePath: ${rawFilePath}`, 'INFO');

  // Normalizar ruta (mismo patrón que get-word-preview)
  let filePath = typeof rawFilePath === 'string' ? rawFilePath : (rawFilePath?.filePath || '');
  let prev = '';
  while (filePath !== prev) {
    prev = filePath;
    try { filePath = decodeURIComponent(filePath); } catch (_) { /* ignore */ }
  }
  const driveLetterMatch = filePath.match(/^([A-Za-z])[\s\-+]+:([/\\].*)$/);
  if (driveLetterMatch) {
    filePath = driveLetterMatch[1] + ':' + driveLetterMatch[2];
    filePath = filePath.replace(/\\/g, '\\').replace(/\//g, '\\');
  }
  sendLog(`[MAIN][read-file-bytes] Ruta normalizada: ${filePath}`, 'INFO');

  // Validar extensión
  const baseName = path.basename(filePath);
  const ext = (path.extname(baseName).slice(1) || '').toLowerCase();
  if (!ext) {
    return { success: false, error: `El archivo no tiene extensión: ${baseName}` };
  }
  if (!KAIR_FV_ALLOWED_EXTS.has(ext)) {
    return {
      success: false,
      error: `Extensión no soportada por file-viewer: .${ext}. Use uno de los formatos soportados (Office, PDF, imágenes, video, etc.).`
    };
  }

  try {
    // Verificar acceso
    try {
      await fsp.access(filePath, fs.constants.R_OK);
    } catch (accessError) {
      sendLog(`[MAIN][read-file-bytes] Error de acceso: ${accessError.message}`, 'ERROR');
      return { success: false, error: `El archivo no es accesible o no existe: ${filePath}. Error: ${accessError.message}` };
    }

    // Verificar tamaño antes de leer
    const stat = await fsp.stat(filePath);
    if (stat.size > KAIR_FV_MAX_BYTES) {
      const sizeMB = (stat.size / 1024 / 1024).toFixed(1);
      const limitMB = (KAIR_FV_MAX_BYTES / 1024 / 1024).toFixed(0);
      sendLog(`[MAIN][read-file-bytes] Archivo excede tamaño máximo: ${sizeMB}MB > ${limitMB}MB`, 'ERROR');
      return {
        success: false,
        error: `El archivo pesa ${sizeMB} MB, excede el límite de ${limitMB} MB. Para archivos más grandes contactá al administrador.`
      };
    }

    // Leer bytes
    const buffer = await fsp.readFile(filePath);
    const bytes = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
    sendLog(`[MAIN][read-file-bytes] OK — ${baseName} (${buffer.length} bytes, .${ext})`, 'INFO');

    return {
      success: true,
      data: {
        bytes,            // Uint8Array (ipcRenderer lo recibe como Buffer en Node y se restaura en el renderer)
        name: baseName,
        ext: ext,
        size: buffer.length
      }
    };
  } catch (error) {
    sendLog(`[MAIN][read-file-bytes] Error leyendo ${filePath}: ${error.message}`, 'ERROR');
    return { success: false, error: error.message };
  }
});

// --- Manejadores para el Visor de Documentos ---

// --- Manejadores para el módulo de Objetivos SST ---

// Handler para obtener la ruta del archivo Excel de objetivos
ipcMain.handle('get-objetivos-excel-path', async (event, companyName) => {
  try {
    sendLog(`[MAIN] Obteniendo ruta del archivo Excel de objetivos para la empresa: ${companyName}`, 'INFO');

    // Cargar la configuración para obtener las rutas de la empresa
    const configData = await fsp.readFile(configPath, 'utf8');
    const config = JSON.parse(configData);

    if (!config.companyPaths || !config.companyPaths[companyName]) {
      throw new Error(`No se encontró configuración para la empresa: ${companyName}`);
    }

    const companyConfig = config.companyPaths[companyName];
    const companyRootPath = companyConfig.root;
    const companyStructure = companyConfig.structure?.structure;

    let targetFolderPath = null;

    // 1. Intentar encontrar la carpeta específica del submódulo usando el mapeo
    if (companyStructure) {
        // Buscar el submódulo "2.2.1"
        targetFolderPath = searchInStructure(companyStructure, "2.2.1");
        if (targetFolderPath) {
            sendLog(`[MAIN] Carpeta de "2.2.1 Objetivos SST" encontrada en mapeo: ${targetFolderPath}`, 'INFO');
        }
    }

    // Si no se encuentra en el mapeo, usar la raíz (fallback, aunque menos preciso)
    const searchPath = targetFolderPath || companyRootPath;

    if (!searchPath) {
      throw new Error(`No se encontró la ruta raíz ni la carpeta del submódulo para la empresa: ${companyName}`);
    }

    // Función de búsqueda local en la carpeta específica (o recursiva si es necesario)
    async function findObjetivosFile(dir, recursive = false) {
      try {
        const entries = await fsp.readdir(dir, { withFileTypes: true });

        // Prioridad 1: Búsqueda exacta del archivo esperado
        const exactMatch = entries.find(e =>
            !e.isDirectory() &&
            e.name.toUpperCase().includes('GI-FO-044 OBJETIVOS Y METAS DEL SST') &&
            !e.name.startsWith('~$')
        );
        if (exactMatch) return path.join(dir, exactMatch.name);

        // Prioridad 2: Búsqueda flexible pero ROBUSTA dentro de esta carpeta
        for (const entry of entries) {
          const name = entry.name.toLowerCase();
          const fullPath = path.join(dir, entry.name);

          if (entry.isDirectory()) {
             if (recursive) {
                 // Evitar carpetas del sistema
                 if (name.startsWith('.') || name === 'node_modules') continue;
                 const res = await findObjetivosFile(fullPath, true);
                 if (res) return res;
             }
          } else {
            // Ignorar archivos temporales
            if (name.startsWith('~$')) continue;

            // Ignorar archivos de Psicosocial explícitamente
            if (name.includes('psicosocial')) continue;

            // Criterios de coincidencia
            // Debe ser excel y contener (objetivos Y metas) O (objetivos Y sst)
            if (name.endsWith('.xlsx') || name.endsWith('.xls')) {
                 if ((name.includes('objetivos') && name.includes('metas')) ||
                     (name.includes('objetivos') && name.includes('sst'))) {
                     return fullPath;
                 }
            }
          }
        }
      } catch (error) {
         // sendLog(`[MAIN] Error buscando en ${dir}: ${error.message}`, 'WARN');
      }
      return null;
    }

    // Buscar primero solo en la carpeta destino (sin recursividad profunda si es la carpeta del submódulo)
    // Si targetFolderPath existe, buscamos ahí. Si no, buscamos recursivamente desde la raíz.
    let excelFilePath = await findObjetivosFile(searchPath, !targetFolderPath);

    if (!excelFilePath) {
        // Fallback final: Si falló la búsqueda específica, intentar búsqueda recursiva amplia desde la raíz
        // pero con filtros estrictos
        if (targetFolderPath) {
             sendLog(`[MAIN] No se encontró en la carpeta específica. Buscando en toda la empresa...`, 'WARN');
             excelFilePath = await findObjetivosFile(companyRootPath, true);
        }
    }

    if (!excelFilePath) {
      throw new Error(`No se encontró el archivo "GI-FO-044 OBJETIVOS Y METAS DEL SST.xlsx" en la ruta de la empresa.`);
    }

    sendLog(`[MAIN] Archivo Excel de objetivos seleccionado: ${excelFilePath}`, 'INFO');

    return {
      success: true,
      filePath: excelFilePath
    };
  } catch (error) {
    sendLog(`[MAIN] Error obteniendo ruta del archivo Excel de objetivos: ${error.message}`, 'ERROR');
    return { success: false, error: error.message };
  }
});

// Handler para cargar datos del archivo Excel de objetivos
ipcMain.handle('load-objetivos-excel-data', async (event, filePath) => {
  try {
    sendLog(`[MAIN] Cargando datos del archivo Excel de objetivos: ${filePath}`, 'INFO');

    // Verificar que el archivo existe
    try {
      await fsp.access(filePath, fs.constants.R_OK);
      sendLog(`[MAIN] Archivo Excel accesible: ${filePath}`, 'DEBUG');
    } catch (accessError) {
      sendLog(`[MAIN] Error de acceso al archivo Excel ${filePath}: ${accessError.message}`, 'ERROR');
      return { success: false, error: `El archivo no es accesible o no existe: ${filePath}. Error: ${accessError.message}` };
    }

    // Leer el archivo Excel
    const workbook = xlsx.readFile(filePath);
    const sheetName = workbook.SheetNames[0]; // Tomar la primera hoja
    const worksheet = workbook.Sheets[sheetName];

    // Obtener los datos como JSON
    const jsonData = xlsx.utils.sheet_to_json(worksheet, { header: 1, defval: "" });

    // Extraer la política desde la celda A6
    let policyText = '';
    if (worksheet['A6']) {
        policyText = worksheet['A6'].v ? worksheet['A6'].v.toString() : '';
    }

    // Extraer los objetivos
    // ESTRUCTURA DEL EXCEL:
    // - Fila 5 (índice 4): Encabezados de columnas
    // - Fila 6 (índice 5): Primer fila de datos
    // Mapeo de columnas:
    // B (índice 1): Objetivos estratégicos
    // C (índice 2): Indicadores de gestión
    // D (índice 3): Fórmula
    // E (índice 4): Meta
    // F (índice 5): Frecuencia
    // G (índice 6): Responsable
    // H (índice 7): Principle ID (1-4)

    const startIndex = 5; // Fila 6 (índice 5) - DONDE COMIENZAN LOS DATOS
    const objectivesData = [];

    sendLog(`[MAIN][Objetivos] Iniciando lectura desde fila 6 (índice ${startIndex})`, 'INFO');
    sendLog(`[MAIN][Objetivos] Total de filas en el Excel: ${jsonData.length}`, 'INFO');

    for (let i = startIndex; i < jsonData.length; i++) {
      const row = jsonData[i];
      
      // Debug: mostrar las primeras 3 filas encontradas
      if (i < startIndex + 3) {
        sendLog(`[MAIN][Objetivos] Fila ${i + 1}: ${JSON.stringify(row)}`, 'DEBUG');
      }
      
      // Verificar si existe el objetivo en la columna B (índice 1)
      if (row && row[1]) {
        const objectiveValue = row[1] ? row[1].toString() : '';
        
        // Solo agregar si el objetivo no está vacío
        if (objectiveValue.trim() !== '') {
          objectivesData.push({
            id: objectivesData.length + 1,
            objective:   objectiveValue,
            indicator:   row[2] ? row[2].toString() : '',
            formula:     row[3] ? row[3].toString() : '',
            goal:        row[4] ? row[4].toString() : '',
            frequency:   row[5] ? row[5].toString() : '',
            responsible: row[6] ? row[6].toString() : '',
            principleId: row[7] ? parseInt(row[7]) || null : null  // Col H: principio asignado (1-4), null = auto-detectar
          });
          sendLog(`[MAIN][Objetivos] Fila ${i + 1}: Objetivo encontrado: "${objectiveValue.substring(0, 50)}..."`, 'INFO');
        }
      }
    }

    sendLog(`[MAIN][Objetivos] Total de objetivos leídos: ${objectivesData.length} registros`, 'INFO');

    return {
      success: true,
      data: {
        policyText: policyText,
        objectivesData: objectivesData
      }
    };
  } catch (error) {
    sendLog(`[MAIN] Error cargando datos del archivo Excel de objetivos: ${error.message}`, 'ERROR');
    return { success: false, error: error.message };
  }
});

// Handler para guardar datos en el archivo Excel de objetivos
ipcMain.handle('save-objetivos-excel-data', async (event, filePath, data) => {
  try {
    sendLog(`[MAIN][Objetivos][GUARDADO] === INICIO DEL GUARDADO ===`, 'INFO');
    sendLog(`[MAIN][Objetivos][GUARDADO] Archivo: ${filePath}`, 'INFO');
    
    const dataRows = data.objectivesData || [];
    sendLog(`[MAIN][Objetivos][GUARDADO] Datos a guardar: ${dataRows.length} registros`, 'INFO');

    // Verificar que el archivo existe
    try {
      await fsp.access(filePath, fs.constants.R_OK);
      sendLog(`[MAIN][Objetivos][GUARDADO] Archivo Excel accesible para escritura`, 'DEBUG');
    } catch (accessError) {
      sendLog(`[MAIN][Objetivos][GUARDADO] Error de acceso al archivo: ${accessError.message}`, 'ERROR');
      return { success: false, error: `El archivo no es accesible o no existe: ${filePath}. Error: ${accessError.message}` };
    }

    // Leer el archivo Excel existente
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(filePath);

    // Obtener la primera hoja
    const worksheet = workbook.getWorksheet(1);
    sendLog(`[MAIN][Objetivos][GUARDADO] Hoja obtenida: ${worksheet.name}`, 'INFO');
    sendLog(`[MAIN][Objetivos][GUARDADO] Total de filas actuales: ${worksheet.rowCount}`, 'INFO');

    // Actualizar la política en la celda A6
    if (data.policyText) {
      worksheet.getCell('A6').value = data.policyText;
      sendLog(`[MAIN][Objetivos][GUARDADO] Política actualizada en celda A6`, 'DEBUG');
    }

    // ESTRUCTURA DEL EXCEL:
    // - Fila 5 (índice 5 en ExcelJS 1-based): Encabezados de columnas
    // - Fila 6 (índice 6 en ExcelJS 1-based): PRIMER FILA DE DATOS
    // Mapeo de columnas:
    // B (col 2): Objetivos estratégicos
    // C (col 3): Indicadores de gestión
    // D (col 4): Fórmula
    // E (col 5): Meta
    // F (col 6): Frecuencia
    // G (col 7): Responsable
    // H (col 8): Principle ID (1-4)

    const startIndex = 6; // Fila 6 en ExcelJS (1-based) - DONDE COMIENZAN LOS DATOS
    sendLog(`[MAIN][Objetivos][GUARDADO] Iniciando escritura desde fila ${startIndex}`, 'INFO');

    // ESTRATEGIA DE LIMPIEZA SEGURA:
    // 1. NO limpiar 100 filas indiscriminadamente
    // 2. Solo limpiar las filas necesarias basadas en datos existentes y nuevos
    // 3. Preservar formato, solo cambiar valores
    
    const currentRowCount = worksheet.rowCount;
    const newEndRow = startIndex + dataRows.length - 1;
    const rowsToClear = Math.max(0, currentRowCount - startIndex + 1);
    
    sendLog(`[MAIN][Objetivos][GUARDADO] Filas actuales: ${currentRowCount}, Nuevas filas necesarias: ${newEndRow}`, 'DEBUG');
    sendLog(`[MAIN][Objetivos][GUARDADO] Limpiando ${rowsToClear} filas existentes (desde fila ${startIndex} hasta ${currentRowCount})`, 'DEBUG');

    // Limpiar solo las filas existentes desde startIndex hasta el final
    // Esto preserva el formato y solo elimina valores antiguos
    for (let i = startIndex; i <= currentRowCount; i++) {
      const row = worksheet.getRow(i);
      for (let col = 2; col <= 8; col++) {
        const cell = row.getCell(col);
        // Solo limpiar si hay un valor previo
        if (cell.value !== null && cell.value !== '') {
          cell.value = null;
        }
      }
    }

    sendLog(`[MAIN][Objetivos][GUARDADO] Escribiendo ${dataRows.length} nuevos registros...`, 'INFO');

    // Escribir los nuevos datos comenzando desde fila 6
    dataRows.forEach((obj, index) => {
      const rowNum = startIndex + index;
      const row = worksheet.getRow(rowNum);
      
      row.getCell(2).value = obj.objective   || '';  // Col B: Objetivo
      row.getCell(3).value = obj.indicator   || '';  // Col C: Indicador
      row.getCell(4).value = obj.formula     || '';  // Col D: Fórmula
      row.getCell(5).value = obj.goal        || '';  // Col E: Meta
      row.getCell(6).value = obj.frequency   || '';  // Col F: Frecuencia
      row.getCell(7).value = obj.responsible || '';  // Col G: Responsable
      row.getCell(8).value = (obj.principleId != null) ? obj.principleId : ''; // Col H: principleId
      
      // Log de las primeras 3 filas escritas
      if (index < 3) {
        sendLog(`[MAIN][Objetivos][GUARDADO] Fila ${rowNum}: "${obj.objective?.substring(0, 40) || ''}..." - Principle: ${obj.principleId || 'auto'}`, 'DEBUG');
      }
    });

    if (dataRows.length > 3) {
      sendLog(`[MAIN][Objetivos][GUARDADO] ... y ${dataRows.length - 3} registros adicionales`, 'DEBUG');
    }

    // Guardar el archivo
    await workbook.xlsx.writeFile(filePath);

    sendLog(`[MAIN][Objetivos][GUARDADO] === GUARDADO COMPLETADO EXITOSAMENTE ===`, 'INFO');
    sendLog(`[MAIN][Objetivos][GUARDADO] Archivo guardado: ${filePath}`, 'INFO');
    sendLog(`[MAIN][Objetivos][GUARDADO] Total de registros guardados: ${dataRows.length}`, 'INFO');

    return { success: true };
  } catch (error) {
    sendLog(`[MAIN][Objetivos][GUARDADO] ERROR: ${error.message}`, 'ERROR');
    return { success: false, error: error.message };
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// RESULTADOS DE OBJETIVOS SST (JSON en Google Drive)
// ═══════════════════════════════════════════════════════════════════════════

function getResultadosFilePath(excelFilePath) {
  // Guardar el JSON en la misma carpeta que el Excel (Google Drive)
  const dir = path.dirname(excelFilePath);
  return path.join(dir, 'resultados-objetivos.json');
}

ipcMain.handle('get-objetivos-resultados', async (event, excelFilePath) => {
  try {
    const jsonPath = getResultadosFilePath(excelFilePath);
    if (!fs.existsSync(jsonPath)) {
      return { success: true, data: { resultados: {} } };
    }
    const content = await fsp.readFile(jsonPath, 'utf8');
    const data = JSON.parse(content);
    return { success: true, data };
  } catch (error) {
    sendLog(`[MAIN][Objetivos][RESULTADOS] Error leyendo resultados: ${error.message}`, 'WARN');
    return { success: true, data: { resultados: {} } };
  }
});

ipcMain.handle('save-objetivos-resultados', async (event, excelFilePath, resultadosData) => {
  try {
    const jsonPath = getResultadosFilePath(excelFilePath);
    const data = {
      companyName: resultadosData.companyName || '',
      sourceFile: path.basename(excelFilePath),
      lastModified: new Date().toISOString(),
      resultados: resultadosData.resultados || {}
    };
    await fsp.writeFile(jsonPath, JSON.stringify(data, null, 2), 'utf8');
    sendLog(`[MAIN][Objetivos][RESULTADOS] Guardados en: ${jsonPath}`, 'INFO');
    return { success: true };
  } catch (error) {
    sendLog(`[MAIN][Objetivos][RESULTADOS] Error guardando: ${error.message}`, 'ERROR');
    return { success: false, error: error.message };
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// OBJETIVOS SST - RESULTADOS AUTOMÁTICOS (desde submódulos existentes)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Calcula resultados automáticamente desde los datos de los submódulos.
 * Retorna un mapa normalizado: { [keyword]: { resultado, porcentajeReal, source } }
 */
async function calculateAutoResultados(companyName) {
  const resultado = {};
  let rootPath = null;
  try {
    rootPath = await getCompanyRootPath(companyName);
  } catch (e) {
    sendLog(`[AUTO-RESULTADOS] No se pudo obtener rootPath: ${e.message}`, 'WARN');
    return resultado;
  }
  if (!rootPath) return resultado;

  const currentYear = new Date().getFullYear();
  const today = new Date();

  // Ejecutar todas las fuentes en paralelo
  const [capStats, indStats, presStats, evalStats, planStats] = await Promise.all([
    calculateCapacitacionesStats(rootPath).catch(() => null),
    calculateInduccionesStats(rootPath, companyName).catch(() => null),
    calculatePresupuestoStats(rootPath, companyName).catch(() => null),
    calculateEvaluacionInicialStats(rootPath).catch(() => null),
    calculatePlanTrabajoStats(rootPath, currentYear).catch(() => null)
  ]);

  // ── 1. CAPACITACIONES ──────────────────────────────────────────────────────
  if (capStats && capStats.totalCapacitaciones > 0) {
    const total = capStats.totalCapacitaciones;
    const realizadas = capStats.realizadas;
    const pct = capStats.porcentajeCumplimiento;
    resultado['capacitacion'] = {
      resultado: `${realizadas}/${total} capacitaciones completadas`,
      porcentajeReal: pct,
      source: 'auto'
    };
    resultado['capacitaciones'] = resultado['capacitacion'];
  }

  // ── 2. INDUCCIONES ─────────────────────────────────────────────────────────
  if (indStats && indStats.totalTrabajadores > 0) {
    const total = indStats.totalTrabajadores;
    const completadas = indStats.completadas;
    const pendientes = indStats.pendientes;
    const pct = indStats.porcentajeCompletado;
    resultado['induccion'] = {
      resultado: `${completadas}/${total} inducciones completadas (${pendientes} pendientes)`,
      porcentajeReal: pct,
      source: 'auto'
    };
    resultado['reinduccion'] = resultado['induccion'];
  }

  // ── 3. PRESUPUESTO ─────────────────────────────────────────────────────────
  if (presStats && presStats.totalAsignado > 0) {
    const ejecutado = presStats.totalEjecutado;
    const asignado = presStats.totalAsignado;
    const pct = presStats.porcentajeEjecucion;
    resultado['presupuesto'] = {
      resultado: `$${(ejecutado / 1000000).toFixed(1)}M ejecutados de $${(asignado / 1000000).toFixed(1)}M`,
      porcentajeReal: pct,
      source: 'auto'
    };
    resultado['recurso'] = resultado['presupuesto'];
    resultado['recursos'] = resultado['presupuesto'];
    resultado['asignacion'] = resultado['presupuesto'];
  }

  // ── 4. EVALUACIÓN INICIAL ──────────────────────────────────────────────────
  if (evalStats && evalStats.disponible) {
    const cum = evalStats.combinado;
    const hallazgos = cum.totalHallazgos || 0;
    const cumplidos = cum.hallazgosCumplidos || 0;
    const pct = cum.cumplimiento || 0;
    resultado['evaluacion'] = {
      resultado: `${cumplidos}/${hallazgos} hallazgos cumplidos (${pct}%)`,
      porcentajeReal: pct,
      source: 'auto'
    };
    resultado['hallazgo'] = resultado['evaluacion'];
    resultado['hallazgos'] = resultado['evaluacion'];
  }

  // ── 5. PLAN DE TRABAJO ─────────────────────────────────────────────────────
  if (planStats && planStats.celdasProgramadas > 0) {
    const total = planStats.celdasProgramadas;
    const ejecutadas = planStats.celdasEjecutadas;
    const pct = planStats.porcentajeAvanceCeldas;
    resultado['plan'] = {
      resultado: `${ejecutadas}/${total} celdas del plan cumplidas`,
      porcentajeReal: pct,
      source: 'auto'
    };
    resultado['trabajo'] = resultado['plan'];
    resultado['actividad'] = resultado['plan'];
    resultado['plan de trabajo'] = resultado['plan'];
  }

  // ── 6. INSPECCIONES ────────────────────────────────────────────────────────
  try {
    const inspResult = await require('./main/inspecciones-bridge').getInspeccionesStats
      ? null
      : null;
    // Inspecciones están en módulo separado, intentar vía IPC no es posible aquí.
    // Usar cálculo directo leyendo archivos.
    const recursosPath = path.join(rootPath, '1. Recursos');
    if (fs.existsSync(recursosPath)) {
      const subs = await fsp.readdir(recursosPath);
      const inspFolder = subs.find(s => s.startsWith('4.2') || s.toLowerCase().includes('inspecc'));
      if (inspFolder) {
        const inspPath = path.join(recursosPath, inspFolder);
        const inspFiles = await fsp.readdir(inspPath);
        const programmaFile = inspFiles.find(f => f.toLowerCase().includes('programa') && (f.endsWith('.xlsx') || f.endsWith('.xls')));
        if (programmaFile) {
          const wb = xlsx.readFile(path.join(inspPath, programmaFile));
          const sheet = wb.Sheets[wb.SheetNames[0]];
          const data = xlsx.utils.sheet_to_json(sheet, { header: 1 });
          let totalAct = 0, completadas = 0;
          for (let r = 1; r < data.length; r++) {
            const row = data[r];
            if (!row || row.length < 2) continue;
            const nombre = row[1] || row[0];
            if (!nombre || typeof nombre !== 'string') continue;
            if (nombre.toLowerCase().includes('total')) break;
            totalAct++;
            // Verificar si tiene mark en mes actual (col del mes)
            const mesCol = today.getMonth() + 3; // Columna C=mes1, D=mes2...
            if (mesCol < row.length && (row[mesCol] === 'c' || row[mesCol] === 'C' || row[mesCol] === 'x' || row[mesCol] === 'X')) {
              completadas++;
            }
          }
          if (totalAct > 0) {
            const pct = Math.round((completadas / totalAct) * 100);
            resultado['inspeccion'] = {
              resultado: `${completadas}/${totalAct} inspecciones completadas este mes`,
              porcentajeReal: pct,
              source: 'auto'
            };
            resultado['inspecciones'] = resultado['inspeccion'];
          }
        }
      }
    }
  } catch (e) {
    sendLog(`[AUTO-RESULTADOS] Error calculando inspecciones: ${e.message}`, 'WARN');
  }

  // ── 7. IDENTIFICACIÓN DE PELIGROS ──────────────────────────────────────────
  try {
    const matrizBridge = require('./main/identificacion-peligros-bridge');
    // No se puede llamar directamente, leer JSON de la matriz
    const normalize = (str) => str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const configData = await fsp.readFile(configPath, 'utf8').catch(() => '{}');
    const config = JSON.parse(configData);
    const companyCfg = config.companyPaths?.[companyName];
    if (companyCfg?.path) {
      const empresaPath = companyCfg.path;
      const peligrosDir = path.join(empresaPath, '4. Gestión de los Peligros');
      if (fs.existsSync(peligrosDir)) {
        const subDirs = await fsp.readdir(peligrosDir);
        const ipDir = subDirs.find(d => d.startsWith('4.1') || normalize(d).includes('identificacion'));
        if (ipDir) {
          const ipPath = path.join(peligrosDir, ipDir);
          const ipFiles = await fsp.readdir(ipPath);
          const matrizFile = ipFiles.find(f => f.toLowerCase().includes('matriz') && (f.endsWith('.json') || f.endsWith('.xlsx')));
          if (matrizFile && matrizFile.endsWith('.json')) {
            const matrizData = JSON.parse(await fsp.readFile(path.join(ipPath, matrizFile), 'utf8'));
            let total = 0, evaluados = 0, inaceptables = 0;
            if (matrizData.sedes) {
              for (const sede of matrizData.sedes) {
                for (const proc of (sede.procesos || [])) {
                  for (const cargo of (proc.cargos || [])) {
                    for (const pel of (cargo.peligros || [])) {
                      total++;
                      if (pel.nd != null && pel.ne != null && pel.nc != null) evaluados++;
                      const nr = pel.nrNivel || 'I';
                      if (nr === 'III' || nr === 'IV' || nr === 'V') inaceptables++;
                    }
                  }
                }
              }
            }
            if (total > 0) {
              const tasaEval = Math.round((evaluados / total) * 100);
              const tasaInac = Math.round((inaceptables / total) * 100);
              resultado['peligro'] = {
                resultado: `${evaluados}/${total} peligros evaluados (${inaceptables} inaceptables)`,
                porcentajeReal: tasaEval,
                source: 'auto'
              };
              resultado['riesgo'] = resultado['peligro'];
              resultado['nr'] = resultado['peligro'];
              resultado['peligros'] = resultado['peligro'];
              resultado['riesgos'] = resultado['peligro'];
            }
          }
        }
      }
    }
  } catch (e) {
    sendLog(`[AUTO-RESULTADOS] Error calculando peligros: ${e.message}`, 'WARN');
  }

  // ── 8. ACCIDENTES / FRECUENCIA / SEVERIDAD (leerIndicadores) ────────────────
  try {
    // Buscar archivo INDICADORES: primero en 3.2.3, luego fallback a 6.1.1
    let indicadoresFullPath = null;

    // Intento 1: 3. Gestión de la Salud / 3.2.3*
    const gestionSaludDir = path.join(rootPath, '3. Gestión de la Salud');
    if (fs.existsSync(gestionSaludDir)) {
      const subDirs = fs.readdirSync(gestionSaludDir);
      const registroDir = subDirs.find(d => d.startsWith('3.2.3'));
      if (registroDir) {
        const registroPath = path.join(gestionSaludDir, registroDir);
        const files = fs.readdirSync(registroPath);
        const indicadoresFile = files.find(f => f.toLowerCase().includes('indicadores') && f.endsWith('.xlsx') && !f.startsWith('~$'));
        if (indicadoresFile) indicadoresFullPath = path.join(registroPath, indicadoresFile);
      }
    }

    // Intento 2: 6. Verificación / 6.1.1*
    if (!indicadoresFullPath) {
      const verifDir = path.join(rootPath, '6. Verificación');
      if (fs.existsSync(verifDir)) {
        const verifSubDirs = fs.readdirSync(verifDir);
        const folder611 = verifSubDirs.find(d => d.startsWith('6.1.1'));
        if (folder611) {
          const verifPath = path.join(verifDir, folder611);
          const verifFiles = fs.readdirSync(verifPath);
          const indFile = verifFiles.find(f => f.toLowerCase().includes('indicadores') && f.endsWith('.xlsx') && !f.startsWith('~$'));
          if (indFile) indicadoresFullPath = path.join(verifPath, indFile);
        }
      }
    }

    sendLog(`[AUTO-RESULTADOS] INDICADORES ruta: ${indicadoresFullPath || 'NO ENCONTRADO'}`, 'INFO');

    if (indicadoresFullPath) {
      const indResult = await excelBridge.leerIndicadores(indicadoresFullPath);
      if (indResult.success && indResult.data) {
        const ind = indResult.data;

            // ── Leer meta de Objetivos SST (2.2.1) ──
            let metaObjetivo = null;
            let metaSeveridadObjetivo = null;
            let metaMortalidadObjetivo = null;
            // 📦562 — metas adicionales para que ausentismo/prevalencia/incidencia
            // también calculen porcentajeReal (antes quedaban en 0)
            let metaAusentismoObjetivo = null;
            let metaPrevalenciaObjetivo = null;
            let metaIncidenciaObjetivo = null;
            try {
              const giDir = path.join(rootPath, '2. Gestión Integral del SG-SST');
              if (fs.existsSync(giDir)) {
                const giEntries = fs.readdirSync(giDir);
                const folder221 = giEntries.find(f => f.startsWith('2.2.1'));
                if (folder221) {
                  const objDir = path.join(giDir, folder221);
                  const objFiles = fs.readdirSync(objDir);
                  const objXlsx = objFiles.find(f => f.toLowerCase().endsWith('.xlsx') && !f.startsWith('~$'));
                  if (objXlsx) {
                    const objWb = xlsx.readFile(path.join(objDir, objXlsx));
                    const objWs = objWb.Sheets[objWb.SheetNames[0]];
                    if (objWs) {
                      const objRows = xlsx.utils.sheet_to_json(objWs, { header: 1, defval: '' });
                      for (let r = 0; r < objRows.length; r++) {
                        const colC = String(objRows[r][2] || '').trim().toLowerCase();
                        if (colC.indexOf('frecuencia') >= 0 && colC.indexOf('accidentalidad') >= 0) {
                          const metaRaw = String(objRows[r][4] || '').trim();
                          const match = metaRaw.match(/[\d.]+/);
                          if (match) {
                            metaObjetivo = parseFloat(match[0]);
                            sendLog(`[AUTO-RESULTADOS] Meta Objetivos SST (Frecuencia): ${metaRaw} → ${metaObjetivo}`, 'INFO');
                          }
                        }
                        if (colC.indexOf('severidad') >= 0 && colC.indexOf('accidentalidad') >= 0) {
                          const metaRaw = String(objRows[r][4] || '').trim();
                          const match = metaRaw.match(/[\d.]+/);
                          if (match) {
                            metaSeveridadObjetivo = parseFloat(match[0]);
                            sendLog(`[AUTO-RESULTADOS] Meta Objetivos SST (Severidad): ${metaRaw} → ${metaSeveridadObjetivo}`, 'INFO');
                          }
                        }
                        if (colC.indexOf('mortalidad') >= 0 || (colC.indexOf('proporcion') >= 0 && colC.indexOf('mortal') >= 0)) {
                          const metaRaw = String(objRows[r][4] || '').trim();
                          const match = metaRaw.match(/[\d.]+/);
                          if (match) {
                            metaMortalidadObjetivo = parseFloat(match[0]);
                            sendLog(`[AUTO-RESULTADOS] Meta Objetivos SST (Mortalidad): ${metaRaw} → ${metaMortalidadObjetivo}`, 'INFO');
                          }
                        }
                        // 📦562 — Lectura de metas adicionales (ausentismo, prevalencia, incidencia)
                        if (colC.indexOf('ausentismo') >= 0) {
                          const metaRaw = String(objRows[r][4] || '').trim();
                          const match = metaRaw.match(/[\d.]+/);
                          if (match) {
                            metaAusentismoObjetivo = parseFloat(match[0]);
                            sendLog(`[AUTO-RESULTADOS] Meta Objetivos SST (Ausentismo): ${metaRaw} → ${metaAusentismoObjetivo}`, 'INFO');
                          }
                        }
                        if (colC.indexOf('prevalencia') >= 0 && colC.indexOf('enfermedad') >= 0) {
                          const metaRaw = String(objRows[r][4] || '').trim();
                          const match = metaRaw.match(/[\d.]+/);
                          if (match) {
                            metaPrevalenciaObjetivo = parseFloat(match[0]);
                            sendLog(`[AUTO-RESULTADOS] Meta Objetivos SST (Prevalencia): ${metaRaw} → ${metaPrevalenciaObjetivo}`, 'INFO');
                          }
                        }
                        if (colC.indexOf('incidencia') >= 0 && colC.indexOf('enfermedad') >= 0) {
                          const metaRaw = String(objRows[r][4] || '').trim();
                          const match = metaRaw.match(/[\d.]+/);
                          if (match) {
                            metaIncidenciaObjetivo = parseFloat(match[0]);
                            sendLog(`[AUTO-RESULTADOS] Meta Objetivos SST (Incidencia): ${metaRaw} → ${metaIncidenciaObjetivo}`, 'INFO');
                          }
                        }
                        if (metaObjetivo && metaSeveridadObjetivo && metaMortalidadObjetivo && metaAusentismoObjetivo && metaPrevalenciaObjetivo && metaIncidenciaObjetivo) break;
                      }
                    }
                  }
                }
              }
            } catch (eObj) {
              sendLog(`[AUTO-RESULTADOS] No se pudo leer meta de Objetivos SST: ${eObj.message}`, 'WARN');
            }

            // Usar meta de Objetivos SST si existe, si no usar la del INDICADORES
            const metaFrec = metaObjetivo || ind.config.metaFrecuencia;
            const metaSev = metaSeveridadObjetivo || ind.config.metaSeveridad;

            // ── Auto-fill AT desde 3.2.3 (igual que en renderer) ──
            try {
              const gsDirAuto = path.join(rootPath, '3. Gestión de la Salud');
              if (fs.existsSync(gsDirAuto)) {
                const gsEntriesAuto = fs.readdirSync(gsDirAuto);
                const folder323Auto = gsEntriesAuto.find(f => f.startsWith('3.2.3'));
                if (folder323Auto) {
                  const subDirAuto = path.join(gsDirAuto, folder323Auto);
                  const subEntriesAuto = fs.readdirSync(subDirAuto);
                  const xlsxAuto = subEntriesAuto.find(f => f.toLowerCase().endsWith('.xlsx') && !f.startsWith('~$'));
                  if (xlsxAuto) {
                    const rutaAuto = path.join(subDirAuto, xlsxAuto);
                    const resAutoAT = await excelBridge.contarATPorMes(currentYear, rutaAuto);
                    if (resAutoAT.success && resAutoAT.data && resAutoAT.data.mensual) {
                      const autoAT = resAutoAT.data.mensual;
                      sendLog(`[AUTO-RESULTADOS] Auto AT desde 3.2.3: ${JSON.stringify(autoAT)}`, 'INFO');
                      ind.frecuenciaMensual.forEach(row => {
                        const autoCount = autoAT[row.mes] || 0;
                        if (autoCount > 0) {
                          row.accidentes = autoCount;
                          row.indiceFrecuencia = row.trabajadores > 0
                            ? Math.round(((autoCount / row.trabajadores) * 100) * 10000) / 10000
                            : 0;
                        }
                      });
                    }
                  }
                }
              }
            } catch (eAuto) {
              sendLog(`[AUTO-RESULTADOS] No se pudo auto-fill AT: ${eAuto.message}`, 'WARN');
            }

            // ── Cargar diasCargados desde severidad-data.json ──
            try {
              const jsonSevPath = path.join(rootPath, 'severidad-data.json');
              if (fs.existsSync(jsonSevPath)) {
                const rawSev = fs.readFileSync(jsonSevPath, 'utf8');
                const allSevData = JSON.parse(rawSev);
                const yearSevData = allSevData[String(currentYear)] || {};
                ind.severidadMensual.forEach(row => {
                  const mesData = yearSevData[String(row.mes)] || {};
                  row.diasCargados = mesData.diasCargados || 0;
                  row.indiceSeveridad = row.trabajadores > 0
                    ? Math.round((((row.diasPerdidos + row.diasCargados) / row.trabajadores) * 100) * 10000) / 10000
                    : 0;
                });
                // ── Override eventosMortalesMensual con severidad: diasCargados === 6000 → 1 mortal ──
                ind.eventosMortalesMensual.forEach(row => {
                  const mesData = yearSevData[String(row.mes)] || {};
                  const diasCargados = mesData.diasCargados || 0;
                  row.diasCargados = diasCargados;
                  row.eventosMortales = diasCargados === 6000 ? 1 : 0;
                });
                sendLog(`[AUTO-RESULTADOS] diasCargados cargados desde JSON para severidad + mortalidad`, 'INFO');
              }
            } catch (eSevJson) {
              sendLog(`[AUTO-RESULTADOS] No se pudo cargar diasCargados: ${eSevJson.message}`, 'WARN');
            }

            // ── Frecuencia (IF) - Promedio anual entre 12 meses ──
            const promIF = ind.frecuenciaMensual.length > 0
              ? (ind.frecuenciaMensual.reduce((s, m) => s + m.indiceFrecuencia, 0) / 12).toFixed(4)
              : 0;

            resultado['frecuencia'] = {
              resultado: `IF promedio: ${promIF} (meta: ${metaFrec})`,
              porcentajeReal: metaFrec > 0
                ? Math.min(100, Math.round((1 - promIF / metaFrec) * 100))
                : 0,
              source: 'auto'
            };

            // ── Severidad (IS) - Promedio anual entre 12 meses ──
            const promIS = ind.severidadMensual.length > 0
              ? (ind.severidadMensual.reduce((s, m) => s + m.indiceSeveridad, 0) / 12).toFixed(4)
              : 0;

            resultado['severidad'] = {
              resultado: `IS promedio: ${promIS} (meta: ${metaSev})`,
              porcentajeReal: metaSev > 0
                ? Math.min(100, Math.round((1 - promIS / metaSev) * 100))
                : 0,
              source: 'auto'
            };
            resultado['severidad de accidentalidad'] = resultado['severidad'];

            // ── Total AT ──
            const totalDiasPerdidos = ind.severidadMensual.reduce((s, m) => s + m.diasPerdidos, 0);

            // Total AT para mortalidad: auto-fill desde 3.2.3
            let totalATMortal = ind.totalAT2024;
            try {
              const gsDirMort = path.join(rootPath, '3. Gestión de la Salud');
              if (fs.existsSync(gsDirMort)) {
                const gsEntriesMort = fs.readdirSync(gsDirMort);
                const folder323Mort = gsEntriesMort.find(f => f.startsWith('3.2.3'));
                if (folder323Mort) {
                  const subDirMort = path.join(gsDirMort, folder323Mort);
                  const subEntriesMort = fs.readdirSync(subDirMort);
                  const xlsxMort = subEntriesMort.find(f => f.toLowerCase().endsWith('.xlsx') && !f.startsWith('~$'));
                  if (xlsxMort) {
                    const rutaMort = path.join(subDirMort, xlsxMort);
                    const resMortAT = await excelBridge.contarATPorMes(currentYear, rutaMort);
                    if (resMortAT.success && resMortAT.data && resMortAT.data.mensual) {
                      const autoATMort = resMortAT.data.mensual;
                      let sumAT = 0;
                      ind.eventosMortalesMensual.forEach(row => {
                        const autoCount = autoATMort[row.mes] || 0;
                        if (autoCount > 0) row.totalATMes = autoCount;
                        sumAT += row.totalATMes;
                      });
                      totalATMortal = sumAT;
                      sendLog(`[AUTO-RESULTADOS] Total AT mortalidad desde 3.2.3: ${totalATMortal}`, 'INFO');
                    }
                  }
                }
              }
            } catch (eMortAT) {
              sendLog(`[AUTO-RESULTADOS] Error auto-fill AT mortalidad: ${eMortAT.message}`, 'WARN');
            }

            // Total AT general (para accidente/AT)
            const totalAT = ind.frecuenciaMensual.reduce((s, m) => s + m.accidentes, 0);
            const totalMortal = ind.eventosMortalesMensual.reduce((s, m) => s + m.eventosMortales, 0);

            resultado['accidente'] = {
              resultado: `${totalAT} AT en ${currentYear} | Mortales: ${totalMortal} | Días perdidos: ${totalDiasPerdidos}`,
              porcentajeReal: 0,
              source: 'auto'
            };
            resultado['at'] = resultado['accidente'];
            resultado['accidentalidad'] = resultado['frecuencia'];

            // ── Mortalidad ──
            const metaMortal = metaMortalidadObjetivo || ind.config.metaMortalidad || 0;
            const proporcionMortal = totalATMortal > 0 ? ((totalMortal / totalATMortal) * 100).toFixed(2) : '0.00';
            resultado['mortalidad'] = {
              resultado: `Proporción mortalidad: ${proporcionMortal}% (${totalMortal} mortales / ${totalATMortal} AT en ${currentYear})`,
              porcentajeReal: metaMortal > 0 ? (parseFloat(proporcionMortal) <= metaMortal ? 100 : 0) : 0,
              source: 'auto'
            };
            resultado['mortal'] = resultado['mortalidad'];

            // ── Ausentismo ──
            const promAusentismo = ind.ausentismoMensual.length > 0
              ? (ind.ausentismoMensual.reduce((s, m) => s + m.tasaAusentismo, 0) / ind.ausentismoMensual.length).toFixed(2)
              : 0;

            // 📦562 — Calcular porcentajeReal usando metaAusentismoObjetivo (leída del Excel 2.2.1)
            const metaAus = metaAusentismoObjetivo || 0;
            const promAusNum = parseFloat(promAusentismo) || 0;
            const pctAusentismo = metaAus > 0
              ? Math.max(0, Math.min(100, Math.round((1 - promAusNum / metaAus) * 100)))
              : 0;

            resultado['ausentismo'] = {
              resultado: `Tasa ausentismo promedio: ${promAusentismo}%`,
              porcentajeReal: pctAusentismo,
              source: 'auto'
            };
            resultado['incapacidad'] = resultado['ausentismo'];

            // ── Prevalencia EL ──
            {
              const totalTrab = ind.frecuenciaMensual.reduce((s, m) => s + m.trabajadores, 0);
              const promTrab = ind.frecuenciaMensual.length > 0 ? Math.round(totalTrab / ind.frecuenciaMensual.length) : 0;
              const totalCasosEL = ind.config.prevalenciaEL || 0;
              const prevalenciaCalc = promTrab > 0 ? ((totalCasosEL / promTrab) * 100000).toFixed(2) : '0.00';

              // 📦562 — Calcular porcentajeReal con metaPrevalenciaObjetivo
              const metaPrev = metaPrevalenciaObjetivo || 0;
              const prevNum = parseFloat(prevalenciaCalc) || 0;
              const pctPrev = metaPrev > 0
                ? Math.max(0, Math.min(100, Math.round((1 - prevNum / metaPrev) * 100)))
                : 0;

              resultado['prevalencia'] = {
                resultado: `Prevalencia EL: ${prevalenciaCalc} por 100.000 trabajadores (${totalCasosEL} casos / ${promTrab} prom. trabajadores)`,
                porcentajeReal: pctPrev,
                source: 'auto'
              };
            }

            // ── Incidencia EL ──
            {
              const totalTrabInc = ind.frecuenciaMensual.reduce((s, m) => s + m.trabajadores, 0);
              const promTrabInc = ind.frecuenciaMensual.length > 0 ? Math.round(totalTrabInc / ind.frecuenciaMensual.length) : 0;
              const totalCasosNuevos = ind.config.incidenciaEL || 0;
              const incidenciaCalc = promTrabInc > 0 ? ((totalCasosNuevos / promTrabInc) * 100000).toFixed(2) : '0.00';

              // 📦562 — Calcular porcentajeReal con metaIncidenciaObjetivo
              const metaInc = metaIncidenciaObjetivo || 0;
              const incNum = parseFloat(incidenciaCalc) || 0;
              const pctInc = metaInc > 0
                ? Math.max(0, Math.min(100, Math.round((1 - incNum / metaInc) * 100)))
                : 0;

              resultado['incidencia'] = {
                resultado: `Incidencia EL: ${incidenciaCalc} por 100.000 trabajadores (${totalCasosNuevos} casos nuevos / ${promTrabInc} prom. trabajadores)`,
                porcentajeReal: pctInc,
                source: 'auto'
              };
            }

            // ── IFA / IG (índices del registro estadístico) ──
            resultado['ifa'] = {
              resultado: `IF promedio: ${promIF} | IS promedio: ${promIS}`,
              porcentajeReal: 0,
              source: 'auto'
            };
          }
      }
  } catch (e) {
    sendLog(`[AUTO-RESULTADOS] Error calculando frecuencia/severidad: ${e.message}`, 'WARN');
  }

  // ── 9. AUSENTISMO ─────────────────────────────────────────────────────────
  try {
    const configData2 = await fsp.readFile(configPath, 'utf8').catch(() => '{}');
    const config2 = JSON.parse(configData2);
    const companyCfg2 = config2.companyPaths?.[companyName];
    if (companyCfg2?.path) {
      const empresaPath = companyCfg2.path;
      const saludDir = path.join(empresaPath, '3. Gestión de la Salud');
      if (fs.existsSync(saludDir)) {
        const subDirs = await fsp.readdir(saludDir);
        const ausDir = subDirs.find(d => d.startsWith('3.3.6') || d.toLowerCase().includes('ausentismo'));
        if (ausDir) {
          const ausPath = path.join(saludDir, ausDir);
          const ausFiles = await fsp.readdir(ausPath);
          const ausFile = ausFiles.find(f => f.toLowerCase().includes('ausentismo') && (f.endsWith('.xlsx') || f.endsWith('.xls')));
          if (ausFile) {
            const wb = xlsx.readFile(path.join(ausPath, ausFile));
            const sheet = wb.Sheets[wb.SheetNames[0]];
            const data = xlsx.utils.sheet_to_json(sheet, { header: 1, defval: '' });
            let headerIdx = 0;
            for (let i = 0; i < Math.min(5, data.length); i++) {
              const row = data[i];
              if (row && row.some(c => String(c).toLowerCase().includes('cedula'))) { headerIdx = i; break; }
            }
            const hdrs = data[headerIdx].map(h => String(h).trim().toLowerCase());
            const iDias = hdrs.findIndex(h => h.includes('dias') || h.includes('incapacidad'));
            const iInicio = hdrs.findIndex(h => h.includes('inicio'));
            const iFin = hdrs.findIndex(h => h.includes('fin'));
            const iClase = hdrs.findIndex(h => h.includes('clase'));

            let totalDias = 0, casos = 0, arlCases = 0;
            for (let r = headerIdx + 1; r < data.length; r++) {
              const row = data[r];
              if (!row || row.length < 2) continue;
              const dias = parseInt(row[iDias]) || 0;
              if (dias > 0) {
                totalDias += dias;
                casos++;
                const clase = iClase >= 0 ? String(row[iClase] || '').toLowerCase() : '';
                if (clase.includes('arl')) arlCases++;
              }
            }
            if (casos > 0) {
              resultado['ausentismo'] = {
                resultado: `${casos} casos activos (${totalDias} días, ${arlCases} PRIC)`,
                porcentajeReal: 0,
                source: 'auto'
              };
              resultado['incapacidad'] = resultado['ausentismo'];
            }
          }
        }
      }
    }
  } catch (e) {
    sendLog(`[AUTO-RESULTADOS] Error calculando ausentismo: ${e.message}`, 'WARN');
  }

  // ── 10. INVESTIGACIÓN DE ACCIDENTES ────────────────────────────────────────
  try {
    const configData3 = await fsp.readFile(configPath, 'utf8').catch(() => '{}');
    const config3 = JSON.parse(configData3);
    const companyCfg3 = config3.companyPaths?.[companyName];
    if (companyCfg3?.path) {
      const empresaPath = companyCfg3.path;
      const saludDir = path.join(empresaPath, '3. Gestión de la Salud');
      if (fs.existsSync(saludDir)) {
        const subDirs = await fsp.readdir(saludDir);
        const invDir = subDirs.find(d => d.startsWith('3.2.2') || d.toLowerCase().includes('investigacion'));
        if (invDir) {
          const invPath = path.join(saludDir, invDir);
          const invFiles = await fsp.readdir(invPath);
          const investigations = invFiles.filter(f => f.endsWith('.pdf') || f.endsWith('.html'));
          if (investigations.length > 0) {
            resultado['investigacion'] = {
              resultado: `${investigations.length} investigaciones realizadas`,
              porcentajeReal: 0,
              source: 'auto'
            };
          }
        }
      }
    }
  } catch (e) {
    sendLog(`[AUTO-RESULTADOS] Error calculando investigaciones: ${e.message}`, 'WARN');
  }

  // ── 11. POLÍTICA SST ──────────────────────────────────────────────────────
  try {
    const politicaStats = await calculatePoliticaStats(rootPath);
    if (politicaStats.documento_encontrado) {
      const estado = politicaStats.actualizada ? 'Actualizada' : 'Por actualizar';
      const fecha = politicaStats.fecha ? new Date(politicaStats.fecha).toLocaleDateString('es-CO') : 'N/D';
      resultado['politica'] = {
        resultado: `Política ${estado} (última: ${fecha})`,
        porcentajeReal: politicaStats.actualizada ? 100 : 50,
        source: 'auto'
      };
    }
  } catch (e) {
    sendLog(`[AUTO-RESULTADOS] Error calculando política: ${e.message}`, 'WARN');
  }

  // ── 12. COPASST / COMITÉ (desde dashboard alertas) ────────────────────────
  try {
    const copasstPath = path.join(rootPath, '1. Recursos', '1.1.6 Conformación de Copasst');
    if (fs.existsSync(copasstPath)) {
      const currentYear2 = new Date().getFullYear();
      const reunionFiles = fs.readdirSync(copasstPath).filter(f => f.endsWith('.pdf') || f.endsWith('.docx'));
      const yearFiles = reunionFiles.filter(f => f.includes(currentYear2.toString()));
      resultado['copasst'] = {
        resultado: `${yearFiles.length} actas de COPASST en ${currentYear2}`,
        porcentajeReal: Math.min(100, Math.round((yearFiles.length / 12) * 100)),
        source: 'auto'
      };
      resultado['comite'] = resultado['copasst'];
    }
  } catch (e) {
    sendLog(`[AUTO-RESULTADOS] Error calculando COPASST: ${e.message}`, 'WARN');
  }

  return resultado;
}

ipcMain.handle('get-objetivos-resultados-auto', async (event, companyName) => {
  try {
    sendLog(`[MAIN][AUTO-RESULTADOS] Calculando resultados auto para: ${companyName}`, 'INFO');
    const autoData = await calculateAutoResultados(companyName);
    sendLog(`[MAIN][AUTO-RESULTADOS] Resultados calculados: ${Object.keys(autoData).length} keywords`, 'INFO');
    return { success: true, data: autoData };
  } catch (error) {
    sendLog(`[MAIN][AUTO-RESULTADOS] Error: ${error.message}`, 'ERROR');
    return { success: false, error: error.message, data: {} };
  }
});

// Handler para guardar datos en el archivo Excel de proveedores (Submódulo 2.9.1)
ipcMain.handle('save-proveedores-excel-data', async (event, filePath, proveedoresData) => {
  try {
    sendLog(`[PROVEEDORES][MAIN] === INICIO GUARDADO DE PROVEEDORES ===`, 'INFO');
    sendLog(`[PROVEEDORES][MAIN] Archivo: ${filePath}`, 'INFO');
    sendLog(`[PROVEEDORES][MAIN] Datos recibidos: ${Array.isArray(proveedoresData) ? proveedoresData.length : 'NO ES ARRAY'} registros`, 'INFO');
    
    // 📊 LOG QUIRÚRGICO: Mostrar estructura exacta de datos recibidos
    if (Array.isArray(proveedoresData) && proveedoresData.length > 0) {
      sendLog(`[PROVEEDORES][DEBUG] === ESTRUCTURA DEL PRIMER REGISTRO ===`, 'DEBUG');
      const primerRegistro = proveedoresData[0];
      sendLog(`[PROVEEDORES][DEBUG] Tipo de dato: ${typeof primerRegistro}`, 'DEBUG');
      sendLog(`[PROVEEDORES][DEBUG] Claves del objeto: ${Object.keys(primerRegistro).join(', ')}`, 'DEBUG');
      sendLog(`[PROVEEDORES][DEBUG] Registro completo: ${JSON.stringify(primerRegistro, null, 2)}`, 'DEBUG');
      
      // Verificar si viene como objeto plano o con estructura criteria
      if (primerRegistro.criteria) {
        sendLog(`[PROVEEDORES][DEBUG] ✅ El registro TIENE objeto 'criteria'`, 'DEBUG');
        sendLog(`[PROVEEDORES][DEBUG] criteria contenido: ${JSON.stringify(primerRegistro.criteria, null, 2)}`, 'DEBUG');
      } else {
        sendLog(`[PROVEEDORES][DEBUG] ❌ El registro NO tiene objeto 'criteria'. Buscando claves alternativas...`, 'DEBUG');
        // Buscar claves que parezcan criterios
        const criteriaKeys = Object.keys(primerRegistro).filter(k => 
          k.includes('ARL') || k.includes('Politica') || k.includes('IPERC') || 
          k.includes('PTA') || k.includes('Capacitacion') || k.includes('EPP') ||
          k.includes('Estadisticas') || k.includes('Clausula') || k.includes('Reporte') ||
          k.includes('Investigacion')
        );
        if (criteriaKeys.length > 0) {
          sendLog(`[PROVEEDORES][DEBUG] Claves encontradas que parecen criterios: ${criteriaKeys.join(', ')}`, 'DEBUG');
          criteriaKeys.forEach(k => {
            sendLog(`[PROVEEDORES][DEBUG]   ${k} = ${primerRegistro[k]}`, 'DEBUG');
          });
        }
      }
    }

    // Verificar que el archivo existe, si no, crear uno nuevo
    let workbook;
    let worksheet;
    let fileExists = false;

    try {
      await fsp.access(filePath, fs.constants.R_OK);
      fileExists = true;
      sendLog(`[MAIN][2.9.1] Archivo Excel existe, leyendo...`, 'DEBUG');
      
      // Leer archivo existente
      workbook = new ExcelJS.Workbook();
      await workbook.xlsx.readFile(filePath);
      
      // Obtener o crear la primera hoja
      if (workbook.worksheets.length > 0) {
        worksheet = workbook.getWorksheet(1);
      } else {
        worksheet = workbook.addWorksheet('Proveedores');
      }
    } catch (accessError) {
      sendLog(`[MAIN][2.9.1] Archivo no existe, creando nuevo: ${accessError.message}`, 'INFO');
      
      // Crear nuevo libro
      workbook = new ExcelJS.Workbook();
      worksheet = workbook.addWorksheet('Proveedores');
      
      // Configurar encabezados (fila 7)
      const headers = [
        'ID', 'Razón Social', 'NIT', 'Tipo', 'Objeto Contractual', 
        'Fecha Evaluación', 'Puntaje (%)', 'Estado', 'Observaciones', 'Ruta Carpeta',
        'ARL/SS', 'Política SST', 'IPERC', 'PTA', 'Capacitación', 
        'EPP', 'Estadísticas', 'Cláusula SST', 'Reporte', 'Investigación'
      ];
      
      // Escribir encabezados en fila 7
      const headerRow = worksheet.getRow(7);
      headers.forEach((header, index) => {
        const cell = headerRow.getCell(index + 1);
        cell.value = header;
        cell.font = { bold: true };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFFFCCCC' } // Rosa claro
        };
        cell.border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' }
        };
      });
      
      // Congelar paneles (dejar filas 1-7 fijas)
      worksheet.views = [{ state: 'frozen', ySplit: 7 }];
    }

    // Limpiar datos anteriores (desde fila 8 en adelante)
    for (let i = 8; i < 1000; i++) {
      const row = worksheet.getRow(i);
      for (let col = 1; col <= 20; col++) {
        row.getCell(col).value = null;
      }
    }

    // Escribir nuevos datos desde fila 8
    proveedoresData.forEach((proveedor, index) => {
      const row = worksheet.getRow(8 + index);

      // 📊 LOG QUIRÚRGICO: Mostrar qué se va a escribir
      sendLog(`[PROVEEDORES][DEBUG] === ESCRITURA REGISTRO ${index + 1} ===`, 'DEBUG');
      sendLog(`[PROVEEDORES][DEBUG] Fila de destino: ${8 + index}`, 'DEBUG');
      sendLog(`[PROVEEDORES][DEBUG] Datos del registro: ${JSON.stringify(proveedor)}`, 'DEBUG');

      // Columna A: ID
      const idValue = proveedor['ID'] || proveedor['id'] || (index + 1);
      row.getCell(1).value = idValue;
      sendLog(`[PROVEEDORES][DEBUG]   A${8 + index} (ID): ${idValue} ← proveedor['ID']='${proveedor['ID']}', proveedor['id']='${proveedor['id']}'`, 'DEBUG');

      // Columna B: Razón Social
      const nameValue = proveedor['Razón Social'] || proveedor['name'] || '';
      row.getCell(2).value = nameValue;
      sendLog(`[PROVEEDORES][DEBUG]   B${8 + index} (Razón Social): ${nameValue} ← proveedor['Razón Social']='${proveedor['Razón Social']}', proveedor['name']='${proveedor['name']}'`, 'DEBUG');

      // Columna C: NIT
      const nitValue = proveedor['NIT'] || proveedor['nit'] || '';
      row.getCell(3).value = nitValue;
      sendLog(`[PROVEEDORES][DEBUG]   C${8 + index} (NIT): ${nitValue} ← proveedor['NIT']='${proveedor['NIT']}', proveedor['nit']='${proveedor['nit']}'`, 'DEBUG');

      // Columna D: Tipo
      const typeValue = proveedor['Tipo'] || proveedor['type'] || 'Servicio';
      row.getCell(4).value = typeValue;
      sendLog(`[PROVEEDORES][DEBUG]   D${8 + index} (Tipo): ${typeValue} ← proveedor['Tipo']='${proveedor['Tipo']}', proveedor['type']='${proveedor['type']}'`, 'DEBUG');

      // Columna E: Objeto Contractual
      const objectValue = proveedor['Objeto Contractual'] || proveedor['object'] || '';
      row.getCell(5).value = objectValue;
      sendLog(`[PROVEEDORES][DEBUG]   E${8 + index} (Objeto Contractual): ${objectValue} ← proveedor['Objeto Contractual']='${proveedor['Objeto Contractual']}', proveedor['object']='${proveedor['object']}'`, 'DEBUG');

      // Columna F: Fecha Evaluación
      const dateValue = proveedor['Fecha Evaluación'] || proveedor['date'] || new Date().toISOString().split('T')[0];
      row.getCell(6).value = dateValue;
      sendLog(`[PROVEEDORES][DEBUG]   F${8 + index} (Fecha): ${dateValue} ← proveedor['Fecha Evaluación']='${proveedor['Fecha Evaluación']}', proveedor['date']='${proveedor['date']}'`, 'DEBUG');

      // Columna G: Puntaje (%)
      const scoreValue = proveedor['Puntaje (%)'] || proveedor['score'];
      row.getCell(7).value = scoreValue !== undefined ? scoreValue : 0;
      sendLog(`[PROVEEDORES][DEBUG]   G${8 + index} (Puntaje): ${scoreValue !== undefined ? scoreValue : 0} ← proveedor['Puntaje (%)']='${proveedor['Puntaje (%)']}', proveedor['score']='${proveedor['score']}'`, 'DEBUG');

      // Columna H: Estado
      const statusValue = proveedor['Estado'] || proveedor['status'] || 'Pendiente';
      row.getCell(8).value = statusValue;
      sendLog(`[PROVEEDORES][DEBUG]   H${8 + index} (Estado): ${statusValue} ← proveedor['Estado']='${proveedor['Estado']}', proveedor['status']='${proveedor['status']}'`, 'DEBUG');

      // Columna I: Observaciones
      const obsValue = proveedor['Observaciones'] || proveedor['observations'] || '';
      row.getCell(9).value = obsValue;
      sendLog(`[PROVEEDORES][DEBUG]   I${8 + index} (Observaciones): ${obsValue} ← proveedor['Observaciones']='${proveedor['Observaciones']}', proveedor['observations']='${proveedor['observations']}'`, 'DEBUG');

      // Columna J: Ruta Carpeta
      const folderValue = proveedor['Ruta Carpeta'] || proveedor['folder'] || '';
      row.getCell(10).value = folderValue;
      sendLog(`[PROVEEDORES][DEBUG]   J${8 + index} (Ruta Carpeta): ${folderValue} ← proveedor['Ruta Carpeta']='${proveedor['Ruta Carpeta']}', proveedor['folder']='${proveedor['folder']}'`, 'DEBUG');

      // Columnas K-T: Criterios de verificación (objeto plano con claves del Excel)
      const arlValue = proveedor['1. ARL/SS'] || proveedor['ARL/SS'] || '';
      row.getCell(11).value = arlValue;
      sendLog(`[PROVEEDORES][DEBUG]   K${8 + index} (ARL/SS): '${arlValue}' ← proveedor['1. ARL/SS']='${proveedor['1. ARL/SS']}', proveedor['ARL/SS']='${proveedor['ARL/SS']}'`, 'DEBUG');
      
      const politicaValue = proveedor['2. Política SST'] || proveedor['Política SST'] || '';
      row.getCell(12).value = politicaValue;
      sendLog(`[PROVEEDORES][DEBUG]   L${8 + index} (Política SST): '${politicaValue}' ← proveedor['2. Política SST']='${proveedor['2. Política SST']}', proveedor['Política SST']='${proveedor['Política SST']}'`, 'DEBUG');
      
      const ipercValue = proveedor['3. IPERC'] || proveedor['IPERC'] || '';
      row.getCell(13).value = ipercValue;
      sendLog(`[PROVEEDORES][DEBUG]   M${8 + index} (IPERC): '${ipercValue}' ← proveedor['3. IPERC']='${proveedor['3. IPERC']}', proveedor['IPERC']='${proveedor['IPERC']}'`, 'DEBUG');
      
      const ptaValue = proveedor['4. PTA'] || proveedor['PTA'] || '';
      row.getCell(14).value = ptaValue;
      sendLog(`[PROVEEDORES][DEBUG]   N${8 + index} (PTA): '${ptaValue}' ← proveedor['4. PTA']='${proveedor['4. PTA']}', proveedor['PTA']='${proveedor['PTA']}'`, 'DEBUG');
      
      const capacitacionValue = proveedor['5. Capacitación'] || proveedor['Capacitación'] || '';
      row.getCell(15).value = capacitacionValue;
      sendLog(`[PROVEEDORES][DEBUG]   O${8 + index} (Capacitación): '${capacitacionValue}' ← proveedor['5. Capacitación']='${proveedor['5. Capacitación']}', proveedor['Capacitación']='${proveedor['Capacitación']}'`, 'DEBUG');
      
      const eppValue = proveedor['6. EPP'] || proveedor['EPP'] || '';
      row.getCell(16).value = eppValue;
      sendLog(`[PROVEEDORES][DEBUG]   P${8 + index} (EPP): '${eppValue}' ← proveedor['6. EPP']='${proveedor['6. EPP']}', proveedor['EPP']='${proveedor['EPP']}'`, 'DEBUG');
      
      const estadisticasValue = proveedor['7. Estadísticas'] || proveedor['Estadísticas'] || '';
      row.getCell(17).value = estadisticasValue;
      sendLog(`[PROVEEDORES][DEBUG]   Q${8 + index} (Estadísticas): '${estadisticasValue}' ← proveedor['7. Estadísticas']='${proveedor['7. Estadísticas']}', proveedor['Estadísticas']='${proveedor['Estadísticas']}'`, 'DEBUG');
      
      const clausulaValue = proveedor['8. Cláusula SST'] || proveedor['Cláusula SST'] || '';
      row.getCell(18).value = clausulaValue;
      sendLog(`[PROVEEDORES][DEBUG]   R${8 + index} (Cláusula SST): '${clausulaValue}' ← proveedor['8. Cláusula SST']='${proveedor['8. Cláusula SST']}', proveedor['Cláusula SST']='${proveedor['Cláusula SST']}'`, 'DEBUG');
      
      const reporteValue = proveedor['9. Reporte'] || proveedor['Reporte'] || '';
      row.getCell(19).value = reporteValue;
      sendLog(`[PROVEEDORES][DEBUG]   S${8 + index} (Reporte): '${reporteValue}' ← proveedor['9. Reporte']='${proveedor['9. Reporte']}', proveedor['Reporte']='${proveedor['Reporte']}'`, 'DEBUG');
      
      const investigacionValue = proveedor['10. Investigación'] || proveedor['Investigación'] || '';
      row.getCell(20).value = investigacionValue;
      sendLog(`[PROVEEDORES][DEBUG]   T${8 + index} (Investigación): '${investigacionValue}' ← proveedor['10. Investigación']='${proveedor['10. Investigación']}', proveedor['Investigación']='${proveedor['Investigación']}'`, 'DEBUG');

      // Aplicar bordes a la fila
      for (let col = 1; col <= 20; col++) {
        row.getCell(col).border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' }
        };
      }
    });

    sendLog(`[PROVEEDORES][DEBUG] === RESUMEN DE ESCRITURA ===`, 'DEBUG');
    sendLog(`[PROVEEDORES][DEBUG] Total registros escritos: ${proveedoresData.length}`, 'DEBUG');
    sendLog(`[PROVEEDORES][DEBUG] Última fila ocupada: ${8 + proveedoresData.length - 1}`, 'DEBUG');

    // Ajustar ancho de columnas
    worksheet.columns = [
      { key: 'id', width: 8 },
      { key: 'name', width: 30 },
      { key: 'nit', width: 15 },
      { key: 'type', width: 12 },
      { key: 'object', width: 35 },
      { key: 'date', width: 14 },
      { key: 'score', width: 12 },
      { key: 'status', width: 12 },
      { key: 'observations', width: 30 },
      { key: 'folder', width: 25 },
      { width: 10 }, { width: 10 }, { width: 10 }, { width: 10 },
      { width: 12 }, { width: 10 }, { width: 12 }, { width: 12 },
      { width: 10 }, { width: 12 }
    ];

    // Guardar archivo
    await workbook.xlsx.writeFile(filePath);

    sendLog(`[PROVEEDORES][MAIN] Archivo guardado exitosamente`, 'INFO');
    
    // 📊 VERIFICACIÓN POST-ESCRITURA
    sendLog(`[PROVEEDORES][DEBUG] === VERIFICACIÓN POST-ESCRITURA ===`, 'DEBUG');
    const verifyWorkbook = new ExcelJS.Workbook();
    await verifyWorkbook.xlsx.readFile(filePath);
    const verifyWorksheet = verifyWorkbook.getWorksheet(1);
    
    for (let i = 8; i <= Math.min(8 + Math.min(3, proveedoresData.length), 8 + 3); i++) {
      const row = verifyWorksheet.getRow(i);
      sendLog(`[PROVEEDORES][DEBUG] [VERIFICACIÓN] Fila ${i}:`, 'DEBUG');
      sendLog(`[PROVEEDORES][DEBUG]   A${i} (ID): ${row.getCell(1).value}`, 'DEBUG');
      sendLog(`[PROVEEDORES][DEBUG]   B${i} (Razón Social): ${row.getCell(2).value}`, 'DEBUG');
      sendLog(`[PROVEEDORES][DEBUG]   K${i} (ARL/SS): ${row.getCell(11).value}`, 'DEBUG');
      sendLog(`[PROVEEDORES][DEBUG]   L${i} (Política SST): ${row.getCell(12).value}`, 'DEBUG');
      sendLog(`[PROVEEDORES][DEBUG]   M${i} (IPERC): ${row.getCell(13).value}`, 'DEBUG');
    }

    sendLog(`[PROVEEDORES][MAIN] Datos de proveedores guardados exitosamente: ${proveedoresData.length} registros`, 'INFO');

    return { success: true };
  } catch (error) {
    sendLog(`[PROVEEDORES][ERROR] Error guardando datos de proveedores: ${error.message}`, 'ERROR');
    console.error('[PROVEEDORES][ERROR] Error stack:', error.stack);
    return { success: false, error: error.message };
  }
});

// ========================================================================
// HANDLERS PARA GESTIÓN DE ARCHIVOS DE PROVEEDORES
// ========================================================================

/**
 * Crea una carpeta para las evidencias de un proveedor
 */
ipcMain.handle('create-provider-folder', async (event, basePath, folderName) => {
  const sendLog = (msg, level = 'INFO') => {
    console.log(`[PROVEEDORES][${level}] ${msg}`);
  };

  try {
    sendLog(`[MAIN] Creando carpeta para proveedor: ${folderName}`, 'INFO');
    sendLog(`[MAIN] Ruta base: ${basePath}`, 'INFO');

    // Normalizar ruta
    const normalizedBase = basePath.replace(/\\/g, '/').replace(/\/+/g, '/');
    const normalizedFolder = folderName.replace(/[^a-zA-Z0-9_\-]/g, '_');
    
    const folderPath = path.join(normalizedBase, normalizedFolder);

    sendLog(`[MAIN] Ruta completa de la carpeta: ${folderPath}`, 'INFO');

    // Verificar si la carpeta ya existe
    if (fs.existsSync(folderPath)) {
      sendLog(`[MAIN] La carpeta ya existe: ${folderPath}`, 'WARN');
      return { success: true, path: folderPath, exists: true };
    }

    // Crear la carpeta recursivamente
    await fsp.mkdir(folderPath, { recursive: true });

    sendLog(`[MAIN] Carpeta creada exitosamente: ${folderPath}`, 'INFO');

    return { success: true, path: folderPath, exists: false };
  } catch (error) {
    sendLog(`[ERROR] Error creando carpeta: ${error.message}`, 'ERROR');
    console.error('[PROVEEDORES][ERROR] Error stack:', error.stack);
    return { success: false, error: error.message };
  }
});

/**
 * Copia un archivo a la carpeta del proveedor (recibe datos en base64)
 */
ipcMain.handle('copy-file-to-provider-folder', async (event, base64Data, destFolderPath, fileName, mimeType) => {
  const sendLog = (msg, level = 'INFO') => {
    console.log(`[PROVEEDORES][${level}] ${msg}`);
  };

  try {
    sendLog(`[MAIN] Copiando archivo: ${fileName}`, 'INFO');
    sendLog(`[MAIN] Destino: ${destFolderPath}`, 'INFO');
    sendLog(`[MAIN] Tipo MIME: ${mimeType || 'no especificado'}`, 'INFO');

    // Normalizar rutas
    const normalizedDest = destFolderPath.replace(/\\/g, '/').replace(/\/+/g, '/');
    const normalizedFileName = fileName.replace(/[^a-zA-Z0-9._\-]/g, '_');

    const destPath = path.join(normalizedDest, normalizedFileName);

    sendLog(`[MAIN] Ruta completa de destino: ${destPath}`, 'INFO');

    // Decodificar datos base64 a buffer
    const fileBuffer = Buffer.from(base64Data, 'base64');

    sendLog(`[MAIN] Tamaño del archivo: ${fileBuffer.length} bytes`, 'INFO');

    // Escribir archivo en el destino
    await fsp.writeFile(destPath, fileBuffer);

    sendLog(`[MAIN] Archivo guardado exitosamente: ${destPath}`, 'INFO');

    return { success: true, path: destPath };
  } catch (error) {
    sendLog(`[ERROR] Error guardando archivo: ${error.message}`, 'ERROR');
    console.error('[PROVEEDORES][ERROR] Error stack:', error.stack);
    return { success: false, error: error.message };
  }
});

/**
 * Lista los archivos en la carpeta de un proveedor
 */
ipcMain.handle('list-provider-files', async (event, folderPath) => {
  const sendLog = (msg, level = 'INFO') => {
    console.log(`[PROVEEDORES][${level}] ${msg}`);
  };

  try {
    sendLog(`[MAIN] Listando archivos en: ${folderPath}`, 'INFO');

    // Normalizar ruta
    const normalizedPath = folderPath.replace(/\\/g, '/').replace(/\/+/g, '/');

    // Verificar que la carpeta existe
    if (!fs.existsSync(normalizedPath)) {
      sendLog(`[WARN] La carpeta no existe: ${normalizedPath}`, 'WARN');
      return { success: false, error: 'La carpeta no existe', files: [] };
    }

    // Leer contenido de la carpeta
    const files = await fsp.readdir(normalizedPath);
    
    // Filtrar solo archivos (no directorios)
    const fileDetails = [];
    for (const file of files) {
      const filePath = path.join(normalizedPath, file);
      const stats = await fsp.stat(filePath);
      if (stats.isFile()) {
        fileDetails.push({
          name: file,
          size: stats.size,
          modified: stats.mtime
        });
      }
    }

    sendLog(`[MAIN] Archivos encontrados: ${fileDetails.length}`, 'INFO');

    return { success: true, files: fileDetails };
  } catch (error) {
    sendLog(`[ERROR] Error listando archivos: ${error.message}`, 'ERROR');
    console.error('[PROVEEDORES][ERROR] Error stack:', error.stack);
    return { success: false, error: error.message, files: [] };
  }
});

// =============================================================================
// HANDLERS PARA DIAGNÓSTICO Y REPARACIÓN DE WORD COM
// =============================================================================

// Handler para diagnóstico de Word COM
ipcMain.handle('diagnose-word-com', async (event) => {
  sendLog(`[MAIN][diagnose-word-com] Ejecutando diagnóstico de Word COM`, 'INFO');
  
  try {
    const pythonPath = await getPython();
    const diagnoseScript = getPythonScriptPath('diagnose_word_com.py');
    
    if (!fs.existsSync(diagnoseScript)) {
      sendLog(`[MAIN][diagnose-word-com] Script de diagnóstico no encontrado: ${diagnoseScript}`, 'ERROR');
      return { success: false, error: `Script no encontrado: ${diagnoseScript}` };
    }
    
    const { stdout, stderr } = await execFilePromise(pythonPath, [diagnoseScript]);
    
    if (stderr) {
      sendLog(`[MAIN][diagnose-word-com] Diagnóstico stderr: ${stderr}`, 'WARN');
    }
    
    try {
      const result = JSON.parse(stdout);
      sendLog(`[MAIN][diagnose-word-com] Diagnóstico completado`, 'INFO');
      return { success: true, data: result };
    } catch (parseError) {
      sendLog(`[MAIN][diagnose-word-com] Error parseando resultado: ${parseError.message}`, 'ERROR');
      return { success: false, error: 'Error parseando diagnóstico', raw: stdout };
    }
  } catch (error) {
    sendLog(`[MAIN][diagnose-word-com] Error ejecutando diagnóstico: ${error.message}`, 'ERROR');
    return { success: false, error: error.message };
  }
});

// Handler para reparación de Word COM
ipcMain.handle('repair-word-com', async (event) => {
  sendLog(`[MAIN][repair-word-com] Iniciando reparación de Word COM`, 'INFO');
  
  try {
    const pythonPath = await getPython();
    const repairScript = getPythonScriptPath('repair_word_com.py');
    
    if (!fs.existsSync(repairScript)) {
      sendLog(`[MAIN][repair-word-com] Script de reparación no encontrado: ${repairScript}`, 'ERROR');
      return { success: false, error: `Script no encontrado: ${repairScript}` };
    }
    
    sendLog(`[MAIN][repair-word-com] Ejecutando script de reparación...`, 'INFO');
    const { stdout, stderr } = await execFilePromise(pythonPath, [repairScript], { timeout: 180000 });
    
    if (stderr) {
      sendLog(`[MAIN][repair-word-com] Reparación stderr: ${stderr}`, 'WARN');
    }
    
    try {
      const result = JSON.parse(stdout);
      sendLog(`[MAIN][repair-word-com] Reparación completada. Éxito: ${result.final_com_working}`, 'INFO');
      return { success: true, data: result };
    } catch (parseError) {
      sendLog(`[MAIN][repair-word-com] Error parseando resultado: ${parseError.message}`, 'ERROR');
      return { success: false, error: 'Error parseando resultado de reparación', raw: stdout };
    }
  } catch (error) {
    sendLog(`[MAIN][repair-word-com] Error ejecutando reparación: ${error.message}`, 'ERROR');
    return { success: false, error: error.message };
  }
});

// =============================================================================
// HANDLERS PARA VISUALIZACIÓN DE DOCUMENTOS WORD
// =============================================================================

ipcMain.handle('get-word-preview', async (event, rawFilePath) => {
  sendLog(`[MAIN][get-word-preview] Solicitud recibida para filePath: ${rawFilePath}`, 'INFO');
  
  // La ruta puede venir codificada, decodificar si es necesario
  let filePath = typeof rawFilePath === 'string' ? rawFilePath : (rawFilePath?.filePath || '');
  let prev = '';
  while (filePath !== prev) {
      prev = filePath;
      try {
          filePath = decodeURIComponent(filePath);
      } catch (e) {
          break;
      }
  }
  
  // Si la ruta empieza con una letra de unidad (ej: G:), usarla directamente
  const driveLetterMatch = filePath.match(/^([A-Za-z]):(.*)$/);
  if (driveLetterMatch) {
      filePath = driveLetterMatch[1] + ':' + driveLetterMatch[2];
      filePath = filePath.replace(/\\/g, '\\').replace(/\//g, '\\');
  }
  
  sendLog(`[MAIN][get-word-preview] Ruta normalizada: ${filePath}`, 'INFO');
  
  let tempPdfPath = '';
  try {
    // Verificar que el archivo de entrada existe y es accesible
    try {
      await fsp.access(filePath, fs.constants.R_OK);
      sendLog(`[MAIN][get-word-preview] Archivo DOCX accesible: ${filePath}`, 'DEBUG');
    } catch (accessError) {
      sendLog(`[MAIN][get-word-preview] Error de acceso al archivo DOCX ${filePath}: ${accessError.message}`, 'ERROR');
      return { success: false, error: `El archivo DOCX no es accesible o no existe: ${filePath}. Error: ${accessError.message}` };
    }

    sendLog(`[MAIN][get-word-preview] Iniciando conversión de Word a PDF para: ${filePath}`, 'INFO');

    // 1. Obtener ruta de Python
    let pythonPath;
    try {
      pythonPath = await getPython();
    } catch (pyError) {
      sendLog(`[MAIN][get-word-preview] Python no disponible: ${pyError.message}`, 'ERROR');
      return { success: false, error: 'Python no está instalado. Instale Python 3.10-3.12 desde python.org' };
    }
    sendLog(`[MAIN][get-word-preview] Usando Python de: ${pythonPath}`, 'DEBUG');

    // 2. Definir rutas de script y archivo temporal
    const pythonScriptPath = getPythonScriptPath('convert_docx_to_pdf.py');
    tempPdfPath = path.join(os.tmpdir(), `preview-${Date.now()}.pdf`);

    // Verificar que el script existe
    if (!fs.existsSync(pythonScriptPath)) {
      sendLog(`[MAIN][get-word-preview] El script de conversión de Word no existe: ${pythonScriptPath}`, 'ERROR');
      return { success: false, error: `Script de conversión no encontrado: ${pythonScriptPath}` };
    }

    sendLog(`[MAIN][get-word-preview] Script de conversión: ${pythonScriptPath}`, 'DEBUG');
    sendLog(`[MAIN][get-word-preview] Archivo de entrada: ${filePath}`, 'DEBUG');
    sendLog(`[MAIN][get-word-preview] Archivo de salida temporal: ${tempPdfPath}`, 'DEBUG');

    // 3. Ejecutar el script de conversión
    const { stdout, stderr } = await execFilePromise(pythonPath, [pythonScriptPath, filePath, tempPdfPath]);
    if (stdout) sendLog(`[MAIN][get-word-preview] Python stdout: ${stdout}`, 'DEBUG');
    if (stderr) sendLog(`[MAIN][get-word-preview] Python stderr: ${stderr}`, 'WARN');

    sendLog(`[MAIN][get-word-preview] Conversión a PDF completada exitosamente.`, 'INFO');

    // 4. Leer el PDF generado
    try {
      await fsp.access(tempPdfPath, fs.constants.R_OK);
      sendLog(`[MAIN][get-word-preview] PDF temporal accesible: ${tempPdfPath}`, 'DEBUG');
    } catch (accessError) {
      sendLog(`[MAIN][get-word-preview] Error de acceso al PDF temporal ${tempPdfPath}: ${accessError.message}`, 'ERROR');
      return { success: false, error: `El PDF temporal no es accesible o no existe: ${tempPdfPath}. Error: ${accessError.message}` };
    }
    const buffer = await fsp.readFile(tempPdfPath);
    sendLog(`[MAIN][get-word-preview] PDF temporal leído. Tamaño: ${buffer.length} bytes`, 'INFO');

    return { success: true, data: buffer.toString('base64') };

  } catch (error) {
    sendLog(`[MAIN][get-word-preview] Error durante la conversión de Word a PDF: ${error.message}`, 'ERROR');
    return { success: false, error: error.message };
  } finally {
    // 5. Limpiar el archivo temporal
    if (tempPdfPath && fs.existsSync(tempPdfPath)) {
      try {
        await fsp.unlink(tempPdfPath);
        sendLog(`[MAIN][get-word-preview] Archivo PDF temporal eliminado: ${tempPdfPath}`, 'INFO');
      } catch (cleanupError) {
        sendLog(`[MAIN][get-word-preview] Error al eliminar el archivo PDF temporal: ${cleanupError.message}`, 'WARN');
      }
    }
  }
});

// =============================================================================
// HANDLERS PARA EDICIÓN DE DOCUMENTOS (POLÍTICA)
// =============================================================================

// Manejador para obtener contenido editable de un documento
ipcMain.handle('get-editable-content', async (event, payload) => {
  // Acepta el payload como objeto o como string directo
  const rawFilePath = typeof payload === 'string' ? payload : (payload?.filePath || '');
  
  sendLog(`[MAIN][get-editable-content] Solicitud recibida para: ${rawFilePath}`, 'INFO');
  
  try {
    // La ruta puede venir codificada, decodificar si es necesario
    let filePath = rawFilePath;
    let prev = '';
    while (filePath !== prev) {
        prev = filePath;
        try {
            filePath = decodeURIComponent(filePath);
        } catch (e) {
            break;
        }
    }
    
    // Si la ruta empieza con una letra de unidad (ej: G:), usarla directamente
    // Esto es importante para unidades de Google Drive
    const driveLetterMatch = filePath.match(/^([A-Za-z]):(.*)$/);
    if (driveLetterMatch) {
        filePath = driveLetterMatch[1] + ':' + driveLetterMatch[2];
        // Normalizar separadores de ruta
        filePath = filePath.replace(/\\/g, '\\').replace(/\//g, '\\');
    }
    
    sendLog(`[MAIN][get-editable-content] Ruta normalizada: ${filePath}`, 'INFO');
    
    // Verificar que el archivo existe
    await fsp.access(filePath, fs.constants.R_OK);
    sendLog(`[MAIN][get-editable-content] Archivo accesible: ${filePath}`, 'DEBUG');
    
    const fileBuffer = await fsp.readFile(filePath);
    const base64Data = fileBuffer.toString('base64');
    const fileName = path.basename(filePath);
    
    // Devolver el contenido como base64 para que el renderer lo procese
    return { 
      success: true, 
      content: base64Data,
      fileName: fileName,
      filePath: filePath
    };
  } catch (error) {
    sendLog(`[MAIN][get-editable-content] Error: ${error.message}`, 'ERROR');
    return { success: false, error: error.message };
  }
});

// Manejador para guardar documento editado
ipcMain.handle('save-edited-document', async (event, payload) => {
  // Acepta el payload como objeto o con las propiedades sueltas
  const rawFilePath = payload?.filePath || '';
  const content = payload?.content || '';
  
  sendLog(`[MAIN][save-edited-document] Solicitud para guardar: ${rawFilePath}`, 'INFO');
  
  try {
    // La ruta puede venir codificada, decodificar si es necesario
    let filePath = rawFilePath;
    let prev = '';
    while (filePath !== prev) {
        prev = filePath;
        try {
            filePath = decodeURIComponent(filePath);
        } catch (e) {
            break;
        }
    }
    
    // Si la ruta empieza con una letra de unidad (ej: G:), usarla directamente
    const driveLetterMatch = filePath.match(/^([A-Za-z]):(.*)$/);
    if (driveLetterMatch) {
        filePath = driveLetterMatch[1] + ':' + driveLetterMatch[2];
        filePath = filePath.replace(/\\/g, '\\').replace(/\//g, '\\');
    }
    
    sendLog(`[MAIN][save-edited-document] Ruta normalizada: ${filePath}`, 'INFO');
    
    // Verificar que el directorio existe
    const dir = path.dirname(filePath);
    await fsp.mkdir(dir, { recursive: true });
    
    // Guardar el contenido
    if (typeof content === 'string' && content.startsWith('<')) {
      // Es HTML
      const htmlPath = filePath.replace(/\.(docx?|doc)$/i, '_editado.html');
      await fsp.writeFile(htmlPath, content, 'utf8');
      return { 
        success: true, 
        message: 'Documento guardado como HTML',
        savedPath: htmlPath
      };
    } else {
      // Es base64
      try {
        const buffer = Buffer.from(content, 'base64');
        await fsp.writeFile(filePath, buffer);
      } catch (base64Error) {
        await fsp.writeFile(filePath, content, 'utf8');
      }
      return { 
        success: true, 
        message: 'Documento guardado correctamente',
        savedPath: filePath
      };
    }
  } catch (error) {
    sendLog(`[MAIN][save-edited-document] Error: ${error.message}`, 'ERROR');
    return { success: false, error: error.message };
  }
});

// Manejador para abrir editor OnlyOffice
ipcMain.handle('open-onlyoffice-editor', async (event, payload) => {
  const rawFilePath = payload?.filePath || '';
  const fileName = payload?.fileName || '';
  
  sendLog(`[MAIN][open-onlyoffice-editor] Solicitud para abrir: ${rawFilePath}`, 'INFO');
  
  try {
    // Decodificar la ruta si viene codificada
    let filePath = rawFilePath;
    let prev = '';
    while (filePath !== prev) {
        prev = filePath;
        try {
            filePath = decodeURIComponent(filePath);
        } catch (e) {
            break;
        }
    }
    
    // Manejar rutas de unidades de red (ej: G:)
    const driveLetterMatch = filePath.match(/^([A-Za-z]):(.*)$/);
    if (driveLetterMatch) {
        filePath = driveLetterMatch[1] + ':' + driveLetterMatch[2].replace(/\\/g, '\\\\').replace(/\//g, '\\\\');
    }
    
    sendLog(`[MAIN][open-onlyoffice-editor] Ruta normalizada: ${filePath}`, 'INFO');
    
    // Verificar que el archivo existe
    const fs = require('fs');
    if (!fs.existsSync(filePath)) {
      throw new Error(`El archivo no existe: ${filePath}`);
    }
    
    // Construir configuración para el editor OnlyOffice
    // NOTA: El frontend (politica-view.html) inicializa el editor internamente usando DocsAPI
    // Este handler main.js ya no es necesario para el flujo principal, pero se mantiene por compatibilidad
    
    // Generar llave única para el documento
    const documentKey = `doc-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    
    // Registrar la llave en el puente (si el servidor Bridge está corriendo)
    try {
        const http = require('http');
        const postData = JSON.stringify({ key: documentKey, filePath: filePath });
        
        const req = http.request({
            hostname: 'localhost',
            port: 3011,
            path: '/register-key',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(postData)
            }
        }, (res) => {
            console.log(`[Bridge] Registro de llave respondió: ${res.statusCode}`);
        });
        
        req.on('error', (e) => {
        });
        
        req.write(postData);
        req.end();
    } catch (e) {
    }
    
    // Generar configuración completa para DocsAPI de OnlyOffice
    const getFileExtension = (filePath) => {
        const parts = String(filePath).split('.');
        return parts.length > 1 ? '.' + parts.pop().toLowerCase() : '';
    };

    const getDocumentType = (extension) => {
        const ext = String(extension).toLowerCase().replace('.', '');
        if (['doc', 'docx'].includes(ext)) return 'word';
        if (['xls', 'xlsx'].includes(ext)) return 'cell';
        if (['ppt', 'pptx'].includes(ext)) return 'slide';
        return 'word';
    };

    // Usar la variable documentKey declarada al inicio
    const currentDocumentKey = documentKey;
    const callbackUrl = `http://host.docker.internal:3011/track?key=${currentDocumentKey}`;
    
    // Obtener configuración del Bridge (CON JWT)
    try {
        const http = require('http');
        const postData = JSON.stringify({
            filePath: filePath,
            fileName: fileName,
            documentKey: currentDocumentKey
        });
        
        const configResult = await new Promise((resolve, reject) => {
            const req = http.request({
                hostname: 'localhost',
                port: 3011,
                path: '/get-editor-config',
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Content-Length': Buffer.byteLength(postData)
                }
            }, (res) => {
                let data = '';
                res.on('data', chunk => data += chunk);
                res.on('end', () => {
                    try {
                        resolve(JSON.parse(data));
                    } catch (e) {
                        reject(new Error('Error parseando respuesta del Bridge'));
                    }
                });
            });
            
            req.on('error', reject);
            req.write(postData);
            req.end();
        });
        
        if (!configResult.success) {
            throw new Error(configResult.error || 'Error generando configuración');
        }
        
        // Retornar configuración con URL completa del editor
        const bridgeConfig = configResult.config;
        const documentUrl = bridgeConfig.document?.url || '';
        const bridgeDocKey = bridgeConfig.document?.key || currentDocumentKey;
        const bridgeCallbackUrl = bridgeConfig.editorConfig?.callbackUrl || callbackUrl;
        const jwtToken = bridgeConfig.token || '';
        
        console.log('[MAIN] 🔍 Config recibida del bridge:');
        console.log('[MAIN] 🔍 document.url:', documentUrl);
        console.log('[MAIN] 🔍 document.key:', bridgeDocKey);
        console.log('[MAIN] 🔍 editorConfig.callbackUrl:', bridgeCallbackUrl);
        console.log('[MAIN] 🔍 token:', jwtToken ? jwtToken.substring(0, 50) + '...' : 'NINGUNO');
        
        console.log('[MAIN] 📦 Retornando config JSON completa para inicializar DocsAPI');
        
        // Retornar config JSON completa para inicializar DocsAPI
        // NO construir URL con ?fileURL= - eso es el método obsoleto de 2018
        return {
            success: true,
            message: 'Configuración OnlyOffice lista para inicializar DocsAPI',
            editorUrl: 'about:blank', // El frontend cargará wrapper.html
            config: bridgeConfig
        };
    } catch (bridgeError) {
        // Fallback: generar configuración sin JWT (si el Bridge falla)
        console.warn('[MAIN] Usando fallback sin JWT:', bridgeError.message);
        
        const fetchFileUrl = `http://host.docker.internal:3011/fetch-file?filePath=${encodeURIComponent(filePath)}`;
        const extension = getFileExtension(filePath);

        const editorConfig = {
            document: {
                fileType: extension.substring(1).toLowerCase(),
                key: currentDocumentKey,
                title: fileName,
                url: fetchFileUrl,
                permissions: {
                    edit: true,
                    download: true,
                    print: true
                }
            },
            documentType: getDocumentType(extension),
            editorConfig: {
                mode: 'edit',
                lang: 'es-ES',
                callbackUrl: callbackUrl,
                user: {
                    id: 'user-1',
                    name: 'Usuario K+AIR'
                },
                customization: {
                    autosave: true,
                    forcesave: true,
                    compactHeader: false,
                    hideRightMenu: false,
                    hideRulers: false
                }
            },
            onlyofficeServerUrl: 'http://localhost:8080',
            token: ''
        };
        
        console.log('[MAIN] 📦 Retornando config JSON fallback sin JWT');
        
        return {
            success: true,
            message: 'Configuración OnlyOffice lista (fallback sin JWT)',
            editorUrl: 'about:blank',
            config: editorConfig
        };
    }
  } catch (error) {
    sendLog(`[MAIN][open-onlyoffice-editor] Error: ${error.message}`, 'ERROR');
    return { success: false, error: error.message };
  }
});

// Manejador para descargar documentos
ipcMain.handle('download-document', async (event, filePath) => {
  sendLog(`[MAIN][download-document] Solicitud para descargar archivo: ${filePath}`, 'INFO');

  try {
    // Verificar que el archivo existe
    await fsp.access(filePath, fs.constants.R_OK);
    sendLog(`[MAIN][download-document] Archivo verificado: ${filePath}`, 'DEBUG');

    // Enviar el archivo al renderer como base64
    const fileBuffer = await fsp.readFile(filePath);
    const base64Data = fileBuffer.toString('base64');

    // Obtener el nombre del archivo desde la ruta
    const fileName = path.basename(filePath);

    return { success: true, fileName, base64Data };
  } catch (error) {
    sendLog(`[MAIN][download-document] Error al descargar archivo: ${error.message}`, 'ERROR');
    return { success: false, error: error.message };
  }
});

// ===============================
// 📦1195 · El rastro del portal del Plan de Trabajo (el log de la app).
ipcMain.handle('plan-log', (event, mensaje) => {
  try {
    sendLog('[PLAN-HOME] ' + String(mensaje || ''), 'INFO');
  } catch (e) { /* el log nunca debe romper nada */ }
  return true;
});

// Manejador para subir documentos (Drag & Drop)
// ===============================
ipcMain.handle('upload-document', async (event, payload) => {
  const { fileName, base64Data, destinationPath } = payload;
  
  sendLog(`[MAIN][upload-document] Solicitud para subir archivo: ${fileName} a ${destinationPath}`, 'INFO');

  try {
    // 1. Validar que se recibieron los datos necesarios
    if (!fileName || !base64Data || !destinationPath) {
      throw new Error('Datos incompletos para subir el archivo');
    }

    // 2. Normalizar ruta (importante para Windows con espacios/caracteres especiales)
    const normalizedPath = path.normalize(destinationPath);
    
    // 3. Validar que la ruta de destino existe
    await fsp.access(normalizedPath);

    // 4. Validar extensión del archivo (solo tipos permitidos)
    const allowedExtensions = ['.pdf', '.xls', '.xlsx', '.doc', '.docx', '.txt', '.jpg', '.jpeg', '.png'];
    const fileExtension = path.extname(fileName).toLowerCase();

    if (!allowedExtensions.includes(fileExtension)) {
      throw new Error(`Tipo de archivo no permitido: ${fileExtension}. Tipos permitidos: ${allowedExtensions.join(', ')}`);
    }

    // 5. Validar tamaño del archivo (máximo 10MB)
    const fileSizeBytes = Math.ceil((base64Data.length * 3) / 4);
    const maxSizeBytes = 10 * 1024 * 1024; // 10MB

    if (fileSizeBytes > maxSizeBytes) {
      throw new Error(`El archivo excede el tamaño máximo permitido de 10MB. Tamaño: ${(fileSizeBytes / 1024 / 1024).toFixed(2)}MB`);
    }

    // 6. Validar y limpiar nombre del archivo (evitar caracteres especiales)
    const invalidChars = /[<>:"/\\|?*]/g;
    if (invalidChars.test(fileName)) {
      throw new Error('El nombre del archivo contiene caracteres inválidos');
    }

    // 7. Construir ruta completa del archivo (normalizada)
    const filePath = path.normalize(path.join(normalizedPath, fileName));

    // 8. Verificar si el archivo ya existe
    const fileExists = await fsp.access(filePath).then(() => true).catch(() => false);

    if (fileExists) {
      sendLog(`[MAIN][upload-document] El archivo ya existe: ${filePath}`, 'WARN');
      // Nota: Podríamos agregar lógica para renombrar automáticamente o pedir confirmación
      // Por ahora, sobrescribimos el archivo
    }

    // 9. Decodificar base64 a buffer (eliminar data URL prefix si existe)
    const base64DataClean = base64Data.split(',')[1] || base64Data;
    const fileBuffer = Buffer.from(base64DataClean, 'base64');

    // 10. Guardar archivo con manejo robusto de errores
    try {
      await fsp.writeFile(filePath, fileBuffer);
    } catch (writeError) {
      // Si falla con la ruta normalizada, intentar con ruta absoluta
      const absolutePath = path.resolve(filePath);
      sendLog(`[MAIN][upload-document] Reintentando con ruta absoluta: ${absolutePath}`, 'INFO');
      await fsp.writeFile(absolutePath, fileBuffer);
    }

    sendLog(`[MAIN][upload-document] Archivo subido exitosamente: ${filePath}`, 'INFO');

    return { 
      success: true, 
      filePath: filePath,
      fileName: fileName,
      message: fileExists ? 'Archivo actualizado' : 'Archivo subido exitosamente'
    };

  } catch (error) {
    sendLog(`[MAIN][upload-document] Error al subir archivo: ${error.message}`, 'ERROR');
    return {
      success: false,
      error: error.message
    };
  }
});

// ===============================
// Manejador para eliminar documentos
// ===============================
// Helper function: Sleep
// ===============================
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// ===============================
ipcMain.handle('delete-document', async (event, filePath) => {
  sendLog(`[MAIN][delete-document] Solicitud para eliminar archivo: ${filePath}`, 'INFO');

  try {
    // 1. Validar que se recibió la ruta
    if (!filePath) {
      sendLog(`[MAIN][delete-document] Error: Ruta vacía`, 'ERROR');
      throw new Error('Ruta de archivo no válida');
    }

    // 2. Normalizar ruta
    const normalizedPath = path.normalize(filePath);
    sendLog(`[MAIN][delete-document] Ruta normalizada: ${normalizedPath}`, 'DEBUG');

    // 3. Verificar que el archivo existe
    const fileExists = await fsp.access(normalizedPath).then(() => true).catch(() => false);
    sendLog(`[MAIN][delete-document] Archivo existe: ${fileExists}`, 'DEBUG');

    if (!fileExists) {
      sendLog(`[MAIN][delete-document] Error: Archivo no existe en ${normalizedPath}`, 'ERROR');
      throw new Error('El archivo no existe');
    }

    // 4. Verificar que es un archivo (no carpeta)
    const stats = await fsp.stat(normalizedPath);
    sendLog(`[MAIN][delete-document] Stats del archivo: isFile=${stats.isFile()}, size=${stats.size} bytes`, 'DEBUG');

    if (!stats.isFile()) {
      sendLog(`[MAIN][delete-document] Error: No es un archivo`, 'ERROR');
      throw new Error('La ruta no corresponde a un archivo');
    }

    // 5. Eliminar archivo - Estrategia múltiple para Google Drive
    
    // === ESTRATEGIA 1: Mover a papelera (CORREGIDO) ===
    sendLog(`[MAIN][delete-document] Intentando mover a papelera (shell.trashItem)...`, 'INFO');

    try {
      await shell.trashItem(normalizedPath);  // ✅ Método correcto Electron 10+

      // Verificar que se movió
      const stillExists = await fsp.access(normalizedPath).then(() => true).catch(() => false);

      if (!stillExists) {
        sendLog(`[MAIN][delete-document] Archivo movido a papelera exitosamente`, 'INFO');
        return {
          success: true,
          message: 'Archivo eliminado correctamente'
        };
      }

      sendLog(`[MAIN][delete-document] Archivo sigue existiendo después de trashItem`, 'WARN');
    } catch (trashError) {
      sendLog(`[MAIN][delete-document] Error al mover a papelera: ${trashError.message}`, 'WARN');
    }

    // === ESTRATEGIA 2: Liberar handles de Windows (solo Windows) ===
    if (process.platform === 'win32') {
      sendLog(`[MAIN][delete-document] Intentando liberar handles de Windows...`, 'DEBUG');
      try {
        // Abrir y cerrar para intentar liberar locks
        const handle = await fsp.open(normalizedPath, 'r');
        await fsp.close(handle);
        await sleep(500); // Pequeña pausa para liberar
      } catch (e) {
        sendLog(`[MAIN][delete-document] No se pudo liberar handles: ${e.message}`, 'DEBUG');
      }
    }

    // === ESTRATEGIA 3: Eliminación forzada con reintentos mejorados ===
    // Detectar tipo de archivo para ajustar estrategia
    const fileExt = path.extname(normalizedPath).toLowerCase();
    const isExcel = fileExt === '.xlsx' || fileExt === '.xls';
    const isLargeFile = stats.size > 1024 * 1024; // > 1MB
    
    // Configurar reintentos basados en tipo de archivo
    const maxRetries = isExcel || isLargeFile ? 15 : 10;  // 15 para Excel/grandes, 10 para otros
    const delay = isExcel ? 3000 : 2000;  // 3s para Excel, 2s para otros
    
    sendLog(`[MAIN][delete-document] Intentando eliminación forzada (${maxRetries} intentos, ${delay}ms delay)...`, 'INFO');
    sendLog(`[MAIN][delete-document] Tipo: ${fileExt}, Tamaño: ${stats.size} bytes, Es Excel: ${isExcel}`, 'DEBUG');

    let deleted = false;

    for (let i = 0; i < maxRetries; i++) {
      try {
        await fsp.unlink(normalizedPath);
        await sleep(delay);

        const stillExists = await fsp.access(normalizedPath).then(() => true).catch(() => false);

        if (!stillExists) {
          deleted = true;
          sendLog(`[MAIN][delete-document] Archivo eliminado en intento ${i + 1}/${maxRetries}`, 'INFO');
          break;
        }

        sendLog(`[MAIN][delete-document] Reintento ${i + 1}/${maxRetries} - archivo aún existe`, 'WARN');
      } catch (retryError) {
        // Si el error es ENOENT, el archivo ya no existe (éxito)
        if (retryError.code === 'ENOENT') {
          deleted = true;
          break;
        }
        // Otros errores, lanzar
        throw retryError;
      }
    }

    if (!deleted) {
      sendLog(`[MAIN][delete-document] ERROR: El archivo sigue existiendo después de ${maxRetries} intentos`, 'ERROR');
      
      // Mensaje específico para Excel
      if (isExcel) {
        throw new Error('Google Drive tiene el archivo Excel bloqueado. Cierra Excel y Google Drive, luego intenta nuevamente.');
      }
      
      throw new Error('Google Drive tiene el archivo bloqueado. Cierra Google Drive temporalmente e intenta nuevamente.');
    }

    sendLog(`[MAIN][delete-document] Archivo eliminado exitosamente: ${normalizedPath}`, 'INFO');

    return {
      success: true,
      message: 'Archivo eliminado correctamente'
    };

  } catch (error) {
    sendLog(`[MAIN][delete-document] Error al eliminar archivo: ${error.message}`, 'ERROR');

    // Manejo específico para error EPERM (archivo en uso)
    let userMessage = error.message;
    let errorCode = error.code || 'UNKNOWN';

    if (error.code === 'EPERM') {
      userMessage = 'El archivo está abierto en otra aplicación. Ciérralo e intenta nuevamente.';
      sendLog(`[MAIN][delete-document] Archivo está en uso o bloqueado (EPERM)`, 'WARN');
    } else if (error.code === 'ENOENT') {
      userMessage = 'El archivo no existe. Puede que ya haya sido eliminado.';
      sendLog(`[MAIN][delete-document] Archivo no existe (ENOENT)`, 'WARN');
    } else if (error.code === 'EACCES') {
      userMessage = 'No tienes permisos para eliminar este archivo.';
      sendLog(`[MAIN][delete-document] Sin permisos (EACCES)`, 'WARN');
    } else if (error.message.includes('Google Drive')) {
      // Error personalizado para Google Drive
      errorCode = 'GDRIVE_LOCK';
      sendLog(`[MAIN][delete-document] Google Drive bloqueó la eliminación`, 'WARN');
    }

    return {
      success: false,
      error: userMessage,
      code: errorCode
    };
  }
});

// ===============================
// Manejador para abrir archivo con aplicación predeterminada
// ===============================
ipcMain.handle('open-file', async (event, filePath) => {
  const { shell } = require('electron');
  
  sendLog(`[MAIN][open-file] Solicitud para abrir archivo: ${filePath}`, 'INFO');

  try {
    // 1. Validar que se recibió la ruta
    if (!filePath) {
      throw new Error('Ruta de archivo no válida');
    }

    // 2. Normalizar ruta
    const normalizedPath = path.normalize(filePath);

    // 3. Verificar que el archivo existe
    const fileExists = await fsp.access(normalizedPath).then(() => true).catch(() => false);
    
    if (!fileExists) {
      throw new Error('El archivo no existe');
    }

    // 4. Abrir con aplicación predeterminada del sistema
    await shell.openPath(normalizedPath);

    sendLog(`[MAIN][open-file] Archivo abierto exitosamente: ${normalizedPath}`, 'INFO');

    return {
      success: true,
      message: 'Archivo abierto'
    };

  } catch (error) {
    sendLog(`[MAIN][open-file] Error al abrir archivo: ${error.message}`, 'ERROR');
    return {
      success: false,
      error: error.message
    };
  }
});

// ===============================
// Manejador para crear carpeta
// ===============================
ipcMain.handle('create-folder', async (event, payload) => {
  const { parentPath, folderName } = payload;

  sendLog(`[MAIN][create-folder] Solicitud para crear carpeta: "${folderName}" en ${parentPath}`, 'INFO');

  try {
    if (!parentPath || !folderName) {
      throw new Error('Ruta padre o nombre de carpeta no proporcionados');
    }

    const normalizedParent = path.normalize(parentPath);
    const newFolderPath = path.join(normalizedParent, folderName);

    const exists = await fsp.access(newFolderPath).then(() => true).catch(() => false);
    if (exists) {
      throw new Error('Ya existe una carpeta con ese nombre');
    }

    await fsp.mkdir(newFolderPath, { recursive: true });

    sendLog(`[MAIN][create-folder] Carpeta creada exitosamente: ${newFolderPath}`, 'INFO');

    return {
      success: true,
      path: newFolderPath
    };
  } catch (error) {
    sendLog(`[MAIN][create-folder] Error al crear carpeta: ${error.message}`, 'ERROR');
    return {
      success: false,
      error: error.message
    };
  }
});

// ===============================
// Manejador para eliminar carpeta
// ===============================
ipcMain.handle('delete-folder', async (event, payload) => {
  const { folderPath } = payload;

  sendLog(`[MAIN][delete-folder] Solicitud para eliminar carpeta: ${folderPath}`, 'INFO');

  try {
    if (!folderPath) {
      throw new Error('Ruta de carpeta no válida');
    }

    const normalizedPath = path.normalize(folderPath);
    sendLog(`[MAIN][delete-folder] Ruta normalizada: ${normalizedPath}`, 'DEBUG');

    const exists = await fsp.access(normalizedPath).then(() => true).catch(() => false);
    if (!exists) {
      sendLog(`[MAIN][delete-folder] Carpeta no existe: ${normalizedPath}`, 'ERROR');
      return { success: false, error: 'La carpeta no existe', code: 'ENOENT' };
    }

    const stats = await fsp.stat(normalizedPath);
    if (!stats.isDirectory()) {
      throw new Error('La ruta no corresponde a una carpeta');
    }

    try {
      await shell.trashItem(normalizedPath);
      sendLog(`[MAIN][delete-folder] Carpeta movida a papelera exitosamente`, 'INFO');
      return { success: true };
    } catch (trashError) {
      sendLog(`[MAIN][delete-folder] trashItem falló: ${trashError.message}, usando fsp.rm`, 'WARN');
      await fsp.rm(normalizedPath, { recursive: true, force: true });
      sendLog(`[MAIN][delete-folder] Carpeta eliminada con fsp.rm`, 'INFO');
      return { success: true };
    }
  } catch (error) {
    sendLog(`[MAIN][delete-folder] Error al eliminar carpeta: ${error.message}`, 'ERROR');

    let errorCode = 'UNKNOWN';
    if (error.code === 'ENOENT') errorCode = 'ENOENT';
    else if (error.code === 'EACCES' || error.code === 'EPERM') errorCode = 'EACCES';

    return {
      success: false,
      error: error.message,
      code: errorCode
    };
  }
});

ipcMain.handle('rename-item', async (event, payload) => {
  const { itemPath, newName } = payload;

  sendLog(`[MAIN][rename-item] Solicitud para renombrar: ${itemPath} -> ${newName}`, 'INFO');

  try {
    if (!itemPath || !newName) {
      throw new Error('Ruta del item o nuevo nombre no proporcionados');
    }

    const normalizedPath = path.normalize(itemPath);
    const exists = await fsp.access(normalizedPath).then(() => true).catch(() => false);
    if (!exists) {
      return { success: false, error: 'El archivo o carpeta no existe', code: 'ENOENT' };
    }

    const parentDir = path.dirname(normalizedPath);
    const newPath = path.join(parentDir, newName);

    const targetExists = await fsp.access(newPath).then(() => true).catch(() => false);
    if (targetExists) {
      return { success: false, error: 'Ya existe un archivo o carpeta con ese nombre', code: 'EEXIST' };
    }

    await fsp.rename(normalizedPath, newPath);
    sendLog(`[MAIN][rename-item] Renombrado exitosamente: ${newPath}`, 'INFO');
    return { success: true, newPath };
  } catch (error) {
    sendLog(`[MAIN][rename-item] Error: ${error.message}`, 'ERROR');

    let errorCode = 'UNKNOWN';
    if (error.code === 'ENOENT') errorCode = 'ENOENT';
    else if (error.code === 'EACCES' || error.code === 'EPERM') errorCode = 'EACCES';
    else if (error.code === 'EEXIST') errorCode = 'EEXIST';

    return {
      success: false,
      error: error.message,
      code: errorCode
    };
  }
});

// Manejador para obtener la lista de archivos de presupuesto
ipcMain.handle('getPresupuestoFiles', async (event, companyName) => {
  sendLog(`[MAIN] Buscando archivos de presupuesto para: ${companyName} en el submódulo 1.1.3.`);
  try {
      const configData = await fsp.readFile(configPath, 'utf8').catch(() => '{}');
      const config = JSON.parse(configData);

      // --- Lógica para encontrar la ruta del submódulo "1.1.3 Asignación de Recursos" ---
      const normalizedCompanyName = companyName.toLowerCase();
      const companyKey = Object.keys(config.companyPaths || {}).find(
          key => key.toLowerCase() === normalizedCompanyName
      );

      const companyConfig = companyKey ? config.companyPaths[companyKey] : null;

      if (!companyConfig || !companyConfig.structure?.structure) {
          throw new Error(`Empresa "${companyName}" no tiene estructura mapeada.`);
      }

      const actualCompanyStructure = companyConfig.structure.structure;

      // Corregido: searchInStructure devuelve una cadena de texto (la ruta) directamente.
      const submodulePath = searchInStructure(actualCompanyStructure, "1.1.3");

      if (!submodulePath) {
          throw new Error(`No se encontró la ruta para el submódulo '1.1.3 Asignación de Recursos' para la empresa "${companyName}".`);
      }

      sendLog(`[MAIN] Ruta del submódulo '1.1.3 Asignación de Recursos' encontrada: ${submodulePath}`);
      const searchPath = submodulePath;
      // --- FIN Lógica para encontrar la ruta del submódulo ---

      async function findBudgetFilesRecursive(dir) {
          let files = [];
          try {
              const entries = await fsp.readdir(dir, { withFileTypes: true });
              for (const entry of entries) {
                  const fullPath = path.join(dir, entry.name);
                  if (entry.isDirectory()) {
                      files = files.concat(await findBudgetFilesRecursive(fullPath));
                  } else if (
                      !entry.name.startsWith('~$') &&
                      (entry.name.toLowerCase().includes('presupuesto') ||
                       entry.name.toLowerCase().includes('costo') ||
                       entry.name.toLowerCase().includes('gasto') ||
                       entry.name.toLowerCase().includes('recurso') ||
                       entry.name.toLowerCase().includes('asignacion')) &&
                      (entry.name.endsWith('.xlsx') || entry.name.endsWith('.xls'))
                  ) {
                      const stats = await fsp.stat(fullPath);
                      files.push({
                          name: entry.name,
                          path: fullPath,
                          size: stats.size,
                          modified: stats.mtime
                      });
                  }
              }
          } catch (error) {
              sendLog(`[WARN] No se pudo leer el directorio ${dir}: ${error.message}`);
          }
          return files;
      }

      let budgetFiles = await findBudgetFilesRecursive(searchPath); // Usar searchPath aquí

      if (budgetFiles.length > 0) {
           sendLog(`[MAIN] Encontrados ${budgetFiles.length} archivos de presupuesto con búsqueda robusta.`);
           return { success: true, files: budgetFiles };
      }

      // Fallback si no se encuentra nada
      sendLog(`[MAIN] No se encontraron archivos de presupuesto con búsqueda robusta, intentando fallback a archivo de ejemplo.`);
      const ejemploPath = path.join(__dirname, 'utils', 'Presupuesto SG-SST.xlsx');
      if (fs.existsSync(ejemploPath)) {
          const stats = fs.statSync(ejemploPath);
          return {
              success: true,
              files: [{
                  name: 'Ejemplo_Presupuesto_SG-SST.xlsx',
                  path: ejemploPath,
                  size: stats.size,
                  modified: stats.mtime
              }],
              empty: true, // Indicar que es un ejemplo
              message: 'No se encontraron archivos de presupuesto reales. Se muestra un archivo de ejemplo.'
          };
      }

      // Si ni siquiera el ejemplo existe
      return { success: true, files: [], empty: true, message: 'No se encontraron archivos de presupuesto y el archivo de ejemplo no está disponible.' };

  } catch (error) {
      sendLog(`[MAIN] Error en getPresupuestoFiles: ${error.message}`, 'ERROR');
      return { success: false, error: error.message };
  }
});


// Manejador para guardar archivos de presupuesto
ipcMain.handle('saveBudgetFile', async (event, filePath, dataToSave) => {
  return await handleSaveBudgetFile(event, filePath, dataToSave);
});

// Manejador para guardar archivos de presupuesto (nombre alternativo para compatibilidad)
ipcMain.handle('saveBudgetChanges', async (event, filePath, dataToSave) => {
  sendLog(`[MAIN] Guardando cambios de presupuesto en: ${filePath}`, 'INFO');
  // Reutiliza la misma lógica que saveBudgetFile para compatibilidad
  return await handleSaveBudgetFile(event, filePath, dataToSave);
});

// Función auxiliar para manejar la lógica de guardado de presupuesto, reutilizable
async function handleSaveBudgetFile(event, filePath, dataToSave) {
  sendLog(`[MAIN] Guardando archivo de presupuesto: ${filePath}`, 'INFO');

  try {
    // Validar que se hayan recibido los datos necesarios
    if (!dataToSave || !Array.isArray(dataToSave)) {
      throw new Error('Datos de presupuesto no válidos o no proporcionados para guardar');
    }

    // Verificar que la ruta del archivo exista
    await fsp.access(filePath);

    // Verificar el tamaño del archivo para asegurar que no esté vacío
    const stats = await fsp.stat(filePath);
    if (stats.size === 0) {
      throw new Error('El archivo Excel está vacío y no se puede procesar.');
    }

    // Leer el archivo existente
    const workbook = new ExcelJS.Workbook();

    try {
      await workbook.xlsx.readFile(filePath);
    } catch (error) {
      sendLog(`[MAIN] Error al leer el archivo Excel con ExcelJS: ${error.message}`, 'ERROR');
      throw new Error(`No se pudo leer el archivo Excel. Puede estar dañado o en un formato no compatible: ${error.message}`);
    }

    // Verificar si el libro tiene hojas válidas
    if (!workbook.worksheets || workbook.worksheets.length === 0) {
      sendLog(`[DEBUG] No se encontraron hojas en el libro. Intentando crear una nueva hoja.`, 'DEBUG');
      // Si no hay hojas, crear una nueva hoja con un nombre predeterminado
      const newWorksheet = workbook.addWorksheet('Hoja1');

      // Configurar las cabeceras basadas en la estructura esperada del presupuesto
      // Aseguramos que la estructura coincida con lo que el frontend espera
      const headerRow = newWorksheet.getRow(9); // Fila 9 es donde normalmente están los encabezados
      headerRow.values = [
        '', // Columna A vacía
        '', // Columna B vacía
        'Detalle', // Columna C
        'Asignación', // Columna D
        'Ejecutado Acumulado', // Columna E
        '% Ejecutado', // Columna F
        'Enero', // Columna G
        'Febrero', // Columna H
        'Marzo', // Columna I
        'Abril', // Columna J
        'Mayo', // Columna K
        'Junio', // Columna L
        'Julio', // Columna M
        'Agosto', // Columna N
        'Septiembre', // Columna O
        'Octubre', // Columna P
        'Noviembre', // Columna Q
        'Diciembre' // Columna R
      ]; // Columnas A-R

      // Ajustar ancho de columnas
      newWorksheet.columns = [
        { key: 'id', width: 10 },
        { key: 'empty_b', width: 5 },
        { key: 'detalle', width: 30 },
        { key: 'asignacion', width: 15 },
        { key: 'ejecutado_acumulado', width: 15 },
        { key: 'porcentaje_ejecutado', width: 12 },
        { key: 'enero', width: 12 },
        { key: 'febrero', width: 12 },
        { key: 'marzo', width: 12 },
        { key: 'abril', width: 12 },
        { key: 'mayo', width: 12 },
        { key: 'junio', width: 12 },
        { key: 'julio', width: 12 },
        { key: 'agosto', width: 12 },
        { key: 'septiembre', width: 12 },
        { key: 'octubre', width: 12 },
        { key: 'noviembre', width: 12 },
        { key: 'diciembre', width: 12 }
      ];
    }

    // Obtener la primera hoja disponible
    let worksheet = workbook.worksheets[0];
    if (!worksheet) {
      throw new Error('No se pudo acceder a ninguna hoja del archivo Excel.');
    }

    sendLog(`[DEBUG] Hoja seleccionada: ${worksheet.name || 'Hoja sin nombre'}`, 'DEBUG');

    // ============================================================================
    // 🛡️ DETECCIÓN DE FÓRMULAS - IDENTIFICAR CELDAS CON FÓRMULAS COMPARTIDAS
    // ============================================================================
    const formulaCells = new Map(); // Mapa: "row,col" -> { formula, value }
    const totalRowIndices = new Set(); // Filas que son TOTAL (no se deben sobrescribir fórmulas)

    // Detectar filas con "TOTAL" en la columna A o C
    for (let rowIdx = 1; rowIdx <= worksheet.rowCount; rowIdx++) {
      const row = worksheet.getRow(rowIdx);
      const cellA = row.getCell(1);
      const cellC = row.getCell(3);
      
      if (cellA.value && typeof cellA.value === 'string' && cellA.value.includes('TOTAL')) {
        totalRowIndices.add(rowIdx);
        sendLog(`[DEBUG] Fila TOTAL detectada: ${rowIdx}`, 'DEBUG');
      }
    }

    // Detectar celdas con fórmula en el rango de datos (filas 10-78, columnas A-R)
    for (let rowIdx = 10; rowIdx <= Math.min(78, worksheet.rowCount); rowIdx++) {
      const row = worksheet.getRow(rowIdx);
      for (let colIdx = 1; colIdx <= 18; colIdx++) { // A=1, R=18
        const cell = row.getCell(colIdx);
        if (cell.value && typeof cell.value === 'object' && cell.value.formula) {
          const key = `${rowIdx},${colIdx}`;
          formulaCells.set(key, {
            formula: cell.value.formula,
            value: cell.value.result,
            shared: cell.value.sharedFormula
          });
          sendLog(`[DEBUG] Fórmula detectada en ${key}: ${cell.value.formula}`, 'DEBUG');
        }
      }
    }
    sendLog(`[DEBUG] Total de celdas con fórmula detectadas: ${formulaCells.size}`, 'DEBUG');

    // ============================================================================
    // 🛡️ PRESERVACIÓN DE MERGES - LEER Y GUARDAR TODOS LOS MERGES EXISTENTES
    // ============================================================================
    const existingMerges = [];
    if (worksheet.model && worksheet.model.merges) {
      for (const mergeRange of worksheet.model.merges) {
        existingMerges.push(mergeRange);
        sendLog(`[DEBUG] Merge encontrado: ${mergeRange}`, 'DEBUG');
      }
    }
    sendLog(`[DEBUG] Total de merges preservados: ${existingMerges.length}`, 'DEBUG');

    // Mapeo de propiedades a columnas basado en el archivo Excel real de presupuesto
    // Basado en el mapeo de la función de lectura: [índice, columna]
    const columnMapping = {
      'id': [0, 'A'],                    // Índice 0, Columna A - ID
      'detalle': [2, 'C'],               // Índice 2, Columna C - Detalle
      'asignacion': [3, 'D'],            // Índice 3, Columna D - Asignación
      'ejecutado_acumulado': [4, 'E'],   // Índice 4, Columna E - Ejecutado Acumulado
      'porcentaje_ejecutado': [5, 'F'],  // Índice 5, Columna F - % Ejecutado
      'enero': [6, 'G'],                 // Índice 6, Columna G - Enero
      'febrero': [7, 'H'],               // Índice 7, Columna H - Febrero
      'marzo': [8, 'I'],                 // Índice 8, Columna I - Marzo
      'abril': [9, 'J'],                 // Índice 9, Columna J - Abril
      'mayo': [10, 'K'],                // Índice 10, Columna K - Mayo
      'junio': [11, 'L'],               // Índice 11, Columna L - Junio
      'julio': [12, 'M'],               // Índice 12, Columna M - Julio
      'agosto': [13, 'N'],              // Índice 13, Columna N - Agosto
      'septiembre': [14, 'O'],          // Índice 14, Columna O - Septiembre
      'octubre': [15, 'P'],             // Índice 15, Columna P - Octubre
      'noviembre': [16, 'Q'],           // Índice 16, Columna Q - Noviembre
      'diciembre': [17, 'R']            // Índice 17, Columna R - Diciembre
    };

    // Función interna para parsear de forma segura, similar a la del frontend
    const parseValue = (val) => {
      if (typeof val === 'number') return val;
      if (typeof val !== 'string') return 0;
      let cleanValue = val.replace(/\$/g, '').replace(/\s/g, '');
      if (cleanValue.indexOf(',') > cleanValue.indexOf('.')) {
          return parseFloat(cleanValue.replace(/\./g, '').replace(',', '.')) || 0;
      }
      return parseFloat(cleanValue.replace(/,/g, '')) || 0;
    };

    const parsePercentage = (val) => {
        if (typeof val === 'number') return val / 100; // Si ya es un número (ej: 50), convertir a 0.5
        if (typeof val === 'string') {
            const num = parseValue(val.replace('%', ''));
            return (num / 100) || 0;
        }
        return 0;
    };

    // ============================================================================
    // 📝 ESCRITURA DE DATOS - PRESERVANDO FÓRMULAS COMPARTIDAS
    // ============================================================================
    for (let i = 0; i < dataToSave.length; i++) {
      const rowData = dataToSave[i];
      const rowIndex = i + 10;
      const row = worksheet.getRow(rowIndex);

      // Verificar si es una fila TOTAL (no sobrescribir fórmulas)
      const isTotalRow = totalRowIndices.has(rowIndex);

      // Asignar valores CÉLULA POR CÉLULA para preservar completamente la columna B
      // (incluyendo merges, formato y otras propiedades)

      // Columna A (índice 0) - ID
      row.getCell(1).value = rowData.id; // ExcelJS usa índice base 1, así que 1 = columna A

      // ⚠️ COLUMNA B (índice 1) - NO SE TOCA - Se preserva valor, formato y merges
      // No asignamos nada a row.getCell(2) para mantener la celda intacta

      // Columna C (índice 2) - Detalle
      row.getCell(3).value = rowData.detalle;

      // Columna D (índice 3) - Asignación
      row.getCell(4).value = parseValue(rowData.asignacion);
      row.getCell(4).numFmt = '#,##0.00';

      // Columna E (índice 4) - Ejecutado Acumulado
      row.getCell(5).value = parseValue(rowData.ejecutado_acumulado);
      row.getCell(5).numFmt = '#,##0.00';

      // Columna F (índice 5) - Porcentaje Ejecutado
      // ⚠️ VERIFICAR si hay fórmula compartida - si es así, NO sobrescribir
      const formulaKeyF = `${rowIndex},6`; // Columna F = índice 6 en ExcelJS
      if (formulaCells.has(formulaKeyF) && !isTotalRow) {
        // Preservar fórmula compartida - no sobrescribir con valor directo
        sendLog(`[DEBUG] Preservando fórmula en F${rowIndex}`, 'DEBUG');
      } else {
        // No hay fórmula o es fila TOTAL (calculamos el valor)
        row.getCell(6).value = parsePercentage(rowData.porcentaje_ejecutado);
        row.getCell(6).numFmt = '0.00%';
      }

      // Columnas G a R (índices 6-17) - Meses
      const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
                     'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

      meses.forEach((mes, idx) => {
        const colIndex = 7 + idx; // 7 = columna G (índice base 1 de ExcelJS)
        const formulaKey = `${rowIndex},${colIndex}`;
        
        // ⚠️ VERIFICAR si hay fórmula compartida - si es así, NO sobrescribir
        if (formulaCells.has(formulaKey)) {
          // Preservar fórmula compartida
          sendLog(`[DEBUG] Preservando fórmula en columna ${String.fromCharCode(64 + colIndex)}${rowIndex}`, 'DEBUG');
        } else {
          // No hay fórmula, escribir valor normal
          row.getCell(colIndex).value = parseValue(rowData[mes]);
          row.getCell(colIndex).numFmt = '#,##0.00';
        }
      });

      sendLog(`[DEBUG] handleSaveBudgetFile - Escribiendo valores en fila ${rowIndex}${isTotalRow ? ' (TOTAL)' : ''}`, 'DEBUG');
    }

    // ============================================================================
    // 📊 CÁLCULO DE TOTALES DESDE BACKEND (si existe fila TOTAL)
    // ============================================================================
    if (totalRowIndices.size > 0) {
      sendLog(`[DEBUG] Calculando totales para ${totalRowIndices.size} fila(s) TOTAL`, 'DEBUG');
      
      for (const totalRowIdx of totalRowIndices) {
        const totalRow = worksheet.getRow(totalRowIdx);
        
        // Calcular suma de columnas D a R (excluyendo columna F que es porcentaje)
        const columnsToSum = [4, 5]; // D (Asignación), E (Ejecutado)
        const monthColumns = [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18]; // G a R
        
        // Sumar columnas D y E
        columnsToSum.forEach(colIdx => {
          let sum = 0;
          for (let i = 0; i < dataToSave.length; i++) {
            const rowIndex = i + 10;
            const cell = worksheet.getRow(rowIndex).getCell(colIdx);
            if (cell.value && typeof cell.value === 'number') {
              sum += cell.value;
            }
          }
          totalRow.getCell(colIdx).value = sum;
          totalRow.getCell(colIdx).numFmt = '#,##0.00';
        });
        
        // Sumar columnas de meses (G a R)
        monthColumns.forEach(colIdx => {
          let sum = 0;
          for (let i = 0; i < dataToSave.length; i++) {
            const rowIndex = i + 10;
            const cell = worksheet.getRow(rowIndex).getCell(colIdx);
            if (cell.value && typeof cell.value === 'number') {
              sum += cell.value;
            }
          }
          totalRow.getCell(colIdx).value = sum;
          totalRow.getCell(colIdx).numFmt = '#,##0.00';
        });
        
        // Calcular porcentaje total (E / D * 100)
        const asignacionTotal = totalRow.getCell(4).value || 0;
        const ejecutadoTotal = totalRow.getCell(5).value || 0;
        if (asignacionTotal > 0) {
          const porcentajeTotal = ejecutadoTotal / asignacionTotal;
          totalRow.getCell(6).value = porcentajeTotal;
          totalRow.getCell(6).numFmt = '0.00%';
        }
        
        sendLog(`[DEBUG] Totales calculados para fila ${totalRowIdx}`, 'DEBUG');
      }
    }

    // ============================================================================
    // 🛡️ RESTAURACIÓN DE MERGES - REAPLICAR SOLO SI NO EXISTEN YA
    // ============================================================================
    sendLog(`[DEBUG] Restaurando ${existingMerges.length} merges...`, 'DEBUG');
    
    // Obtener merges actuales después de la escritura
    const currentMerges = new Set();
    if (worksheet.model && worksheet.model.merges) {
      for (const mergeRange of worksheet.model.merges) {
        currentMerges.add(mergeRange);
      }
    }
    
    for (const mergeRange of existingMerges) {
      try {
        // Verificar si el merge ya existe (no intentar reaplicar)
        if (currentMerges.has(mergeRange)) {
          sendLog(`[DEBUG] Merge ya existe, omitiendo: ${mergeRange}`, 'DEBUG');
          continue;
        }
        
        // Decodificar el rango del merge (ej: "B11:B20")
        const decodedRange = xlsx.utils.decode_range(mergeRange);

        // Convertir a formato de ExcelJS (1-based)
        const startRow = decodedRange.s.r + 1;
        const startCol = decodedRange.s.c + 1;
        const endRow = decodedRange.e.r + 1;
        const endCol = decodedRange.e.c + 1;

        // Reaplicar el merge usando ExcelJS
        worksheet.mergeCells(startRow, startCol, endRow, endCol);
        sendLog(`[DEBUG] Merge restaurado: ${mergeRange} -> (${startRow},${startCol}):(${endRow},${endCol})`, 'DEBUG');
      } catch (mergeError) {
        sendLog(`[WARN] Error al restaurar merge ${mergeRange}: ${mergeError.message}`, 'WARN');
      }
    }
    sendLog(`[DEBUG] Todos los merges han sido procesados`, 'DEBUG');

    // Guardar el archivo actualizado
    await workbook.xlsx.writeFile(filePath);

    sendLog(`[MAIN] Archivo de presupuesto guardado exitosamente: ${filePath}`, 'INFO');
    return { success: true, message: 'Archivo guardado exitosamente' };
  } catch (error) {
    sendLog(`[MAIN] Error al guardar archivo de presupuesto: ${error.message}`, 'ERROR');
    return { success: false, error: error.message };
  }
}


// Manejar búsqueda de ruta de submódulo
ipcMain.handle('find-submodule-path', async (event, companyName, module, submodule) => {
  try {
    console.log(`[INFO] Finding path for company: ${companyName}, module: ${module}, submodule: ${submodule}`);

    // Cargar la configuración
    const configData = await fsp.readFile(configPath, 'utf8').catch(() => '{}');
    const config = JSON.parse(configData);
    console.log(`[DEBUG] Full config keys: [${Object.keys(config)}]`);

    // Verificar si tenemos rutas de empresa para la empresa especificada
    if (!config.companyPaths || !config.companyPaths[companyName]) {
      const availableCompanies = config.companyPaths ? Object.keys(config.companyPaths) : [];
      console.log(`[ERROR] Company '${companyName}' not found. Available: [${availableCompanies.join(', ')}]`);
      throw new Error(`No configuration found for company: ${companyName}`);
    }

    // Obtener la estructura para esta empresa - Nivel 1
    const companyStructureRoot = config.companyPaths[companyName];
    console.log(`[DEBUG] Company root keys: [${Object.keys(companyStructureRoot)}]`);

    // Obtener la estructura real que contiene las carpetas - Nivel 2 (ESTE ES EL CORRECTO)
    // Según el config.json: config.companyPaths.Tempoactiva.structure.structure
    const actualCompanyStructure = companyStructureRoot.structure?.structure;

    if (!actualCompanyStructure) {
        console.log(`[ERROR] Actual company structure (structure.structure) is missing or invalid.`, companyStructureRoot);
        throw new Error(`Invalid structure found for company: ${companyName}`);
    }

    console.log(`[DEBUG] Actual structure name: '${actualCompanyStructure.name}', path: '${actualCompanyStructure.path}'`);
    console.log(`[DEBUG] Actual structure subdirectories keys: [${Object.keys(actualCompanyStructure.subdirectories || {}).join(', ')}]`);

    // Extraer el código del nombre del submódulo (ej. "1.1.1 Responsable del SG" -> "1.1.1")
    const submoduleCode = submodule.match(/^[0-9.]+/);
    if (!submoduleCode) {
      console.log(`[ERROR] Invalid submodule name format: ${submodule}`);
      throw new Error(`Invalid submodule name format: ${submodule}`);
    }
    const code = submoduleCode[0];
    console.log(`[DEBUG] Extracted code: '${code}'`);

    let foundPath = null;

    // Para ciertos módulos conocidos, buscar primero el módulo y luego el submódulo dentro de él
    // Asumimos que "Recursos" es uno de ellos basado en el log anterior.
    if (module === "Recursos") {
      const resourcesFolderName = "1. Recursos"; // Nombre fijo esperado

      console.log(`[DEBUG] Searching for module '${module}' (folder: '${resourcesFolderName}') containing code '${code}'`);

      // Verificar si la carpeta "1. Recursos" existe en el nivel raíz de la estructura
      if (actualCompanyStructure.subdirectories && actualCompanyStructure.subdirectories[resourcesFolderName]) {
          const resourcesFolderNode = actualCompanyStructure.subdirectories[resourcesFolderName];
          console.log(`[DEBUG] Found '${resourcesFolderName}' folder. Searching inside it for code '${code}'...`);
          // Buscar el submódulo (ej. "1.1.1 Responsable del SG") DENTRO de la carpeta "1. Recursos"
          foundPath = searchInStructure(resourcesFolderNode, code);
      } else {
          console.log(`[WARN] Folder '${resourcesFolderName}' not found at root level. Available root folders: [${Object.keys(actualCompanyStructure.subdirectories || {}).join(', ')}]`);
      }
    }

    // Si no se encontró en un módulo específico o no es un módulo conocido, buscar el código directamente en la raíz
    if (!foundPath) {
      console.log(`[DEBUG] Searching for code '${code}' directly in root structure...`);
      foundPath = searchInStructure(actualCompanyStructure, code);
    }

    if (foundPath) {
      console.log(`[SUCCESS] Path found for '${submodule}': ${foundPath}`);
      return { success: true, path: foundPath };
    } else {
      console.log(`[ERROR] Path for '${submodule}' not found in structure.`);
      return { success: false, error: `No se encontró la ruta para el submódulo '${submodule}'` };
    }
  } catch (error) {
    console.error(`[ERROR] Error in find-submodule-path: ${error.message}`);
    return { success: false, error: error.message };
  }
});

// --- Vigilancia de archivos ---
let capacitacionesFileWatcher = null;
let debounceTimer = null;

ipcMain.on('start-watching-capacitaciones', (event, filePath) => {
  // Detener cualquier watcher anterior
  if (capacitacionesFileWatcher) {
    capacitacionesFileWatcher.close();
  }

  try {
    sendLog(`[MAIN] Iniciando vigilancia sobre el archivo: ${filePath}`, 'INFO');
    capacitacionesFileWatcher = fs.watch(filePath, (eventType, filename) => {
      if (eventType === 'change') {
        // Usar debounce para evitar múltiples eventos rápidos
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          sendLog(`[MAIN] Archivo de capacitaciones modificado: ${filename}. Notificando al renderer.`, 'INFO');
          mainWindow.webContents.send('capacitaciones-file-changed');
        }, 1000); // Esperar 1 segundo antes de notificar
      }
    });

    capacitacionesFileWatcher.on('error', (err) => {
        sendLog(`[MAIN] Error en el watcher de capacitaciones: ${err.message}`, 'ERROR');
    });

  } catch (error) {
      sendLog(`[MAIN] No se pudo iniciar la vigilancia sobre el archivo ${filePath}: ${error.message}`, 'ERROR');
  }
});

ipcMain.on('stop-watching-capacitaciones', () => {
  if (capacitacionesFileWatcher) {
    sendLog('[MAIN] Deteniendo la vigilancia sobre el archivo de capacitaciones.', 'INFO');
    capacitacionesFileWatcher.close();
    capacitacionesFileWatcher = null;
  }
});

// ═══════════════════════════════════════════════════════
// FURAT - Reportes de Accidentes (Submódulo 3.2.1)
// Handlers IPC para dashboard y biblioteca
// (📦658 — declaración placeholder eliminada; los handlers reales se importan
// desde ./main/furat-bridge.js arriba. Ver registerFuratHandlers(app) más abajo.)
// ═══════════════════════════════════════════════════════

// Manejador para la creación de la ventana principal
app.whenReady().then(() => {
  // 📦707-fix24 (2026-08-14) — Re-setear AUMID por si Electron lo perdió durante
  // el ready. Idempotente: si ya está seteado, es no-op.
  app.setAppUserModelId('com.jrfsoluciones.sgsst');

  // 📦465 (2026-07-03) — AUTO-REPARACIÓN DEL ACCESO DIRECTO (mejorada en 📦707-fix26)
  // El instalador NSIS oneClick a veces no crea el .lnk (bug conocido de
  // electron-builder ≥ 24 con .nsh custom) y electron-updater/Squirrel.Windows
  // lo BORRA al actualizar sin recrearlo. Si detectamos que estamos en
  // producción, SIEMPRE reescribimos el .lnk (no solo si no existe) para
  // reflejar el path correcto del .ico. Esto arregla el caso de auto-update
  // desde v0.1.187 (donde el .lnk apunta a una ruta inexistente) a v0.1.188+
  // (donde el .ico está en `$INSTDIR\resources\assets/`). El user nunca se entera.
  if (app.isPackaged && process.platform === 'win32') {
    setImmediate(() => {
      try {
        const desktopShortcut = path.join(app.getPath('desktop'), 'K+AIR.lnk');
        // 📦707-fix26 (2026-08-14) — SIEMPRE reescribir (no solo si no existe)
        // porque el .lnk viejo puede tener un path incorrecto (ej. v0.1.187
        // → v0.1.188: el .ico se movió de $INSTDIR\assets/ a $INSTDIR\resources\assets/,
        // y el .lnk viejo del escritorio sigue apuntando a la ruta vieja).
        sendLog('[SHORTCUT-AUTOFIX] Re-creando acceso directo (puede sobrescribir uno viejo con path incorrecto)...', 'INFO');
        // 📦707-fix26 (2026-08-14) — Quitado `if (!fs.existsSync(desktopShortcut))`.
        // Antes: solo reparaba si faltaba. Ahora: SIEMPRE reescribe para
        // reflejar el path correcto del .ico (v0.1.188+ → $INSTDIR\resources\assets\).
        _ensureDesktopShortcut();
      } catch (autofixErr) {
        sendLog(`[SHORTCUT-AUTOFIX] Error en auto-reparación: ${autofixErr.message}`, 'WARN');
      }
    });
  }

  // Mostrar pantalla de carga inmediatamente
  createLoadingWindow();

  // Crear ventana principal en paralelo (oculta hasta que carga termine)
  if (!isWindowCreated) {
    createWindow();
  }

  // Handler: la pantalla de carga terminó → cerrar loading, mostrar app
  ipcMain.on('loading-complete', () => {
    if (loadingWindow && !loadingWindow.isDestroyed()) {
      loadingWindow.close();
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
      mainWindow.focus();
    }
  });

// Registrar handlers de Archivo y Retención Documental (Submódulo 2.5.1)
try {
registerArchivoRetencionHandlers(app);
sendLog('[MAIN] Handlers de Archivo y Retención Documental (2.5.1) registrados correctamente', 'INFO');
} catch (err) {
sendLog(`[MAIN] Error registrando handlers de Archivo Retención: ${err.message}`, 'ERROR');
}

// Registrar handlers de Inspecciones Sistemáticas (Submódulo 4.2.4)
try {
registerInspeccionesHandlers(app, { getCompanyRootPath });
sendLog('[MAIN] Handlers de Inspecciones Sistemáticas (4.2.4) registrados correctamente', 'INFO');
} catch (err) {
sendLog(`[MAIN] Error registrando handlers de Inspecciones Sistemáticas: ${err.message}`, 'ERROR');
 }

// Registrar handlers de Mantenimiento Periódico (Submódulo 4.2.5)
try {
  registerMantenimientoHandlers(app, { getCompanyRootPath });
  sendLog('[MAIN] Handlers de Mantenimiento Periódico (4.2.5) registrados correctamente', 'INFO');
} catch (err) {
  sendLog(`[MAIN] Error registrando handlers de Mantenimiento Periódico: ${err.message}`, 'ERROR');
}

// Registrar handlers de Identificación de Peligros (Submódulo 4.1.2)
try {
  registerIdentificacionPeligrosHandlers(app, { getCompanyRootPath });
  sendLog('[MAIN] Handlers de Identificación de Peligros (4.1.2) registrados correctamente', 'INFO');
} catch (err) {
  sendLog(`[MAIN] Error registrando handlers de Identificación de Peligros: ${err.message}`, 'ERROR');
}

// Registrar handlers de Revisión por la Alta Dirección (Submódulo 6.1.3)
try {
  registerRevisionAltaDireccionHandlers(app, { getCompanyRootPath, getDb });
  sendLog('[MAIN] Handlers de Revisión por la Alta Dirección (6.1.3) registrados correctamente', 'INFO');
} catch (err) {
  sendLog(`[MAIN] Error registrando handlers de Revisión por la Alta Dirección: ${err.message}`, 'ERROR');
}

// Registrar handlers de Auditoría Anual (Submódulo 6.1.2) — F1 (2026-06-19)
try {
  registerAuditoriaAnualHandlers(app, { getCompanyRootPath, getDb });
  sendLog('[MAIN] Handlers de Auditoría Anual (6.1.2) registrados correctamente', 'INFO');
} catch (err) {
  sendLog(`[MAIN] Error registrando handlers de Auditoría Anual: ${err.message}`, 'ERROR');
}

// Registrar handlers de Definición de Indicadores (Submódulo 6.1.1) — 📦800 (2026-09-21)
try {
  registerVerificacionIndicadoresHandlers(app, { getCompanyRootPath });
  sendLog('[MAIN] Handlers de Definición de Indicadores (6.1.1) registrados correctamente', 'INFO');
} catch (err) {
  sendLog(`[MAIN] Error registrando handlers de Definición de Indicadores: ${err.message}`, 'ERROR');
}

// Registrar handlers de Acciones Preventivas y Correctivas (Submódulo 7.1.1) — F21.41 (2026-06-21)
try {
  registerAccionesPreventivasCorrectivasHandlers(app, { getCompanyRootPath, getDb });
  sendLog('[MAIN] Handlers de Acciones Preventivas y Correctivas (7.1.1) registrados correctamente', 'INFO');
} catch (err) {
  sendLog(`[MAIN] Error registrando handlers de Acciones Preventivas y Correctivas: ${err.message}`, 'ERROR');
}

// Registrar handlers de Seguimiento de Gestación (Salud Materna) — 📦465 (2026-07-03)
try {
  registerGestacionHandlers(app, { getDb });
  // 📦701 (2026-08-11) — Seguimiento de Incapacidad: respaldo en SQLite
  // (fuente de verdad). El Excel ahora es secundario, generado por el
  // usuario con un botón "Exportar a Excel" desde la UI.
  registerSeguimientoIncapacidadHandlers(app, {
    getDb: getDb,
    getPython: getPython,
    obtenerRutaPri: obtenerRutaPri,
    getPythonScriptPath: getPythonScriptPath
  });
  // 📦1095 (2026-11-23) — Ausentismo (3.3.6): 7 canales `ausentismo:*`.
  // El export usa `obtenerRutaAusentismo` (el archivo oficial PI/PG/GI-FO-076)
  // y el exportador de Python, que escribe SIEMPRE sobre una copia.
  registerAusentismoHandlers(app, {
    getDb: getDb,
    getPython: getPython,
    getPythonScriptPath: getPythonScriptPath,
    obtenerRutaAusentismo: obtenerRutaAusentismo
  });
  registerEventosCumplidosHandlers(app, { getDb });
  // 📦705 (2026-08-13) — Roles y Responsabilidades (estándar 1.1.2 Res. 0312 + Dto. 1072).
  // Reemplaza el file viewer legacy del submódulo 1.1.2 con una vista de gestión
  // que cumple con Decreto 1072 art. 2.2.4.6.8. Schema SQLite con 3 tablas
  // (catalogo + asignacion + divulgacion) + seed de 9 roles predefinidos.
  registerRolesResponsabilidadesHandlers(app, { getDb });
  // 📦702 (2026-08-13) — Permisos de Bandeja Integrada por usuario.
  // Registra 2 handlers: users-get-bandeja-integrada-flag y
  // users-set-bandeja-integrada-flag. validateSession se pasa para
  // identificar al user logueado y detectar si es admin global.
  registerBandejaIntegradaPermissionsHandlers(app, { getDb, validateSession });
  // 📦589 — Submódulo 3.1.3 Perfiles de cargo y Profesiograma (Salud)
  registerProfesiogramaHandlers(app, { getDb, getCompanyRootPath });
  registerEvaluacionActionPlansHandlers(app, { getDb });
  // 📦762 — Certificados de aptitud de 3.1.4 Evaluaciones Médicas Ocupacionales
  registerEvaluacionesMedicasHandlers(app, { getDb, getCompanyRootPath });
  registerSyncHandlers(app, { getDb });
  // 📦658 — Handlers IPC del módulo FURAT (upload-file, list-metadata)
  registerFuratHandlers(app);
  // 📦1229 — Handlers IPC de la conexión con la ARL Colmena
  registerArlHandlers(app, { getConfigPath: () => configPath, sendLog: sendLog });
  // 📦1254 — La ultima descarga del 3.2.3 guardada por empresa. La vista
  // guarda el resultado rico al validar; el reloj guarda el basico cuando
  // una corrida automatica termina con la vista cerrada.
  const ultimaDescargaArl = registrarUltimaDescargaArl(app, {
    configPath: configPath,
    log: function (msg) { sendLog('[ArlUltimaDescarga] ' + msg, 'INFO'); }
  });
  // 📦1246 — El reloj de la descarga automática (lunes y viernes a las 9:00
  // por defecto). Corre solo con la app abierta; si estaba cerrada a la hora,
  // la corrida se recupera al abrirla (es la misma regla, evaluada mas tarde).
  registrarProgramadorArl(app, {
    configPath: configPath,
    resolverCarpetaArl: async function (empresa) {
      const dir = await carpetaRegistroEstadistico(empresa);
      return dir ? path.join(dir, 'ARL Colmena') : null;
    },
    exportar: function (params) { return arlExportarReporte(params); },
    preparar: function (carpeta, etiqueta, empresa) {
      arlPrepararDescarga({ carpeta: carpeta, etiqueta: etiqueta, empresa: empresa });
    },
    cerrarPortal: function () { arlCerrarPortal(); },
    guardarResultadoEmpresa: function (empresa, res) {
      return ultimaDescargaArl.guardarResultadoEmpresa(empresa, res);
    },
    notificar: function (corrida) {
      try {
        BrowserWindow.getAllWindows().forEach(function (w) {
          if (!w.isDestroyed() && w.webContents) w.webContents.send('arl:programacion-cambio', corrida);
        });
      } catch (e) { /* sin ventanas */ }
    },
    log: function (msg) { sendLog('[ArlProgramador] ' + msg, 'INFO'); }
  });
  // 📦1253 — El reloj de la consulta automatica de los accidentes sin radicar
  // (3.2.1). Corre con la app abierta; si estaba cerrada a la hora, la
  // corrida se recupera al abrirla (es la misma regla del 3.2.3).
  // La empresa con la que se consulta la registra el 3.2.1 al abrirse:
  // sin empresa NO se adivina (el reloj no puede elegir por el owner).
  // 📦1256 — La ultima consulta del 3.2.1 guardada por empresa, CON su
  // error: la vista guarda el resultado rico al pintar la tabla y el reloj
  // guarda el basico cuando la corrida termina con la vista cerrada.
  const ultimaConsultaFurat = registrarUltimaConsultaFurat(app, {
    configPath: configPath,
    log: function (msg) { sendLog('[FuratUltimaConsulta] ' + msg, 'INFO'); }
  });
  registrarProgramadorFurat(app, {
    configPath: configPath,
    consultar: function (params) { return arlConsultarAccidentesSinRadicar(params); },
    cerrarPortal: function () { arlCerrarPortal(); },
    guardarResultadoEmpresa: function (empresa, res) {
      return ultimaConsultaFurat.guardarResultadoEmpresa(empresa, res);
    },
    sinEmpresasEsError: true,
    notificar: function (corrida) {
      try {
        BrowserWindow.getAllWindows().forEach(function (w) {
          if (!w.isDestroyed() && w.webContents) w.webContents.send('furat:programacion-cambio', corrida);
        });
      } catch (e) { /* sin ventanas */ }
    },
    log: function (msg) { sendLog('[FuratProgramador] ' + msg, 'INFO'); }
  });
  // 📦708 (2026-08-15) — Handlers IPC del submódulo Presupuesto (1.1.3).
  // FASE 0: 15 canales registrados (14 stubs + 1 diag). Ninguno expuesto en
  // preload.js todavía. La UI sigue usando el flujo viejo (Excel) intacto.
  registerPresupuestoHandlers(app, { getDb, validateSession });
  // 📦825 (2026-09-29) — Handlers IPC de los programas del 3.1.2 (Medicina
  // Preventiva): 7 canales `medprev:programas:*`. Mutaciones con auth dura
  // (validateSession) — lección de la auditoría 2026-09-29 (GH-1 soft-auth).
  registerMedprevProgramasHandlers(app, { getDb, validateSession });
  // 📦827 (2026-09-30) — Handlers IPC de los DATOS del programa SVE del 3.1.2:
  // 13 canales `medprev:sve:*`. Acá es donde el contenido del SVE pasa de
  // localStorage (que no viajaba entre máquinas) a SQLite (que sí viaja por el
  // .kairsync, vía main/sync-serializer.js). Mutaciones con auth dura.
  registerMedprevSveDatosHandlers(app, { getDb, validateSession });
  // 📦709 (2026-08-15) — Handlers IPC del módulo Gestión Humana (nuevo top-level).
  // FASE 0: 16 canales registrados (15 stubs + 1 diag). Ninguno expuesto en
  // preload.js todavía. La UI no existe aún — viene en Fases 4-6.
  // Patrón distinto a presupuesto: usa .init(ipcMain) en vez de require('electron')
  // para que los tests puedan inyectar el mock sin Module._resolveFilename hack.
  registerGestionHumanaHandlers.init(ipcMain);
  registerGestionHumanaHandlers(app, { getDb, validateSession });
  // 📦1152 (2026-12-02) — ST-09 · Seguimiento de Selección: 9 canales + restaurarAspirante (📦1153)
  // camelCase (getSeleccionSeguimiento, createAspirante, …). Mismo patrón
  // .init(ipcMain) para que los tests inyecten el mock.
  registerSeleccionSeguimientoHandlers.init(ipcMain);
  registerSeleccionSeguimientoHandlers(app, { getDb, validateSession });
  // 📦101 (2026-08-20) — Firma Electrónica K+AIR v1 (I-101).
  // Registra 13 canales `firma:*`. Usa safeStorage para apiKey + client_instance_id.
  // NO pisa nada del submódulo GH; canales con prefijo distinto (`firma:` vs `gh:`).
  registerFirmaHandlers.init(ipcMain);
  registerFirmaHandlers(app, { appVersion: app.getVersion() });
  // 📦2.2 (2026-09-08) — Handlers IPC del módulo Representante Legal (K+AIR Firma Dual).
  // 5 canales: rep-legal:get / upsert / delete / validateForFirma / diag.
  // Patrón .init(ipcMain) + register(app, { getDb, validateSession }) como GH.
  registerRepLegalHandlers.init(ipcMain);
  registerRepLegalHandlers(app, { getDb, validateSession });
  // 📦904 (2026-10-17) — Handlers IPC de identificacion de la empresa para firma.
  // 2 canales: empresa-datos-firma:get / empresa-datos-firma:upsert.
  registerEmpresaDatosFirmaHandlers.init(ipcMain);
  registerEmpresaDatosFirmaHandlers(app, { getDb, validateSession });
  // 📦538 (FIX orden init) — Generar pcId y arrancar auto-sync DESPUES de
  // que registerSyncHandlers haya llamado a syncService.init() (setea _configPath).
  // Si se llama antes, _getAllCompanies() retorna [] porque _configPath es null
  // y ninguna empresa se inicia con auto-sync.
  pcidGenerator.ensurePcId(app.getPath('userData'));
  const syncService = require('./main/sync-service');
  syncService.startAutoSyncForAllEnabled();
  sendLog('[SYNC] Auto-sync multipc inicializado para empresas habilitadas', 'INFO');
  sendLog('[MAIN] Handlers de Seguimiento de Gestación (Salud Materna) y Sync multipc registrados correctamente', 'INFO');
} catch (err) {
  sendLog(`[MAIN] Error registrando handlers de Gestación: ${err.message}`, 'ERROR');
}

// Registrar handlers de K+AIR Calendar — eventos rápidos (botón calendario del header)
try {
  registerEventosRapidosHandlers(app, { getDb });
  sendLog('[MAIN] Handlers de K+AIR Calendar / eventos-rapidos registrados correctamente', 'INFO');
} catch (err) {
  sendLog(`[MAIN] Error registrando handlers de eventos-rapidos: ${err.message}`, 'ERROR');
}

// Notificaciones persistentes (correo + eventos) — bridge IPC + servicio de detección.
// SIEMPRE después de que la DB esté lista (getDb() ya resuelve la conexión).
try {
  registerNotificationsHandlers(app, { getDb: getDb, validateSession: validateSession });

  // ── Task 5: Fuentes de calendario (12 fuentes) ──
  // Cada fuente llama a las funciones YA EXISTENTES (handlers extraídos a
  // funciones nombradas o puentes exportados) — NO duplica la lógica
  // fin de semana→lunes ni la lectura de Excels. list(range) devuelve
  // eventos { id, title, date, start, type, empresa }; el servicio hace el
  // filtro estricto de ventana (now-PAST_SLACK .. now+ventana) después.

  // Empresas habilitadas (misma query que getEnabledCompanies de abajo).
  function _notifEmpresas() {
    try {
      var db2 = getDb();
      var rows2 = db2.prepare('SELECT DISTINCT company_key FROM companies').all();
      return rows2.map(function (r) { return r.company_key; });
    } catch (e) { return []; }
  }

  // ventanaRango devuelve ISO UTC; los generadores/puentes esperan fechas
  // locales YYYY-MM-DD (mismo formato que pasa el adapter del calendario).
  // Se amplia ±1 día para no perder eventos de frontera (el servicio
  // descarta los extra con el filtro estricto de ventana).
  function _notifRango(range) {
    try {
      var d1 = new Date(range && range.startIso);
      var d2 = new Date(range && range.endIso);
      if (isNaN(d1.getTime()) || isNaN(d2.getTime())) return {};
      var p = function (n) { return String(n).padStart(2, '0'); };
      var f = function (d) { return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
      d1.setDate(d1.getDate() - 1);
      d2.setDate(d2.getDate() + 1);
      return { start: f(d1), end: f(d2) };
    } catch (e) { return {}; }
  }

  // Fuente GLOBAL (recordatorios): genera una vez y emite UN evento por
  // empresa habilitada (el modelo de notificaciones es por empresa: cada
  // empresa ve su recordatorio; el dedupe_key incluye company_key).
  function _notifGlobalSource(id, genFn) {
    return {
      id: id,
      list: async function (range) {
        try {
          var res = await genFn(_notifRango(range));
          var evs = (res && res.success && res.data) || [];
          var empresas = _notifEmpresas();
          var out = [];
          for (var i = 0; i < evs.length; i++) {
            var ev = evs[i];
            if (!ev || !ev.id || !ev.date) continue;
            for (var j = 0; j < empresas.length; j++) {
              out.push(Object.assign({}, ev, { empresa: empresas[j] }));
            }
          }
          return out;
        } catch (e) { return []; }
      }
    };
  }

  // Fuente POR EMPRESA: itera las empresas habilitadas llamando a la función
  // existente y etiqueta cada evento con su empresa (si no la trae).
  function _notifPorEmpresaSource(id, listDeEmpresa) {
    return {
      id: id,
      list: async function (range) {
        try {
          var rango = _notifRango(range);
          var empresas = _notifEmpresas();
          var out = [];
          for (var i = 0; i < empresas.length; i++) {
            var res = await listDeEmpresa(empresas[i], rango);
            var evs = (res && res.success && res.data) || [];
            for (var j = 0; j < evs.length; j++) {
              if (evs[j] && !evs[j].empresa) evs[j].empresa = empresas[i];
            }
            out.push.apply(out, evs);
          }
          return out;
        } catch (e) { return []; }
      }
    };
  }

  // Cache TTL para las fuentes que leen Excels SIN cache propio
  // (capacitaciones y mantenimiento): el tick corre cada 60s y un Excel no
  // cambia por minuto — leerlo en cada tick bloquea el proceso main de forma
  // síncrona (~1s por tick). Se refresca cada 10 min; si la lectura lanza,
  // se devuelve [] SIN cachear (reintenta al próximo tick). Inspecciones ya
  // tiene cache propio por mtime en el puente y queda sin TTL (fresca).
  var NOTIF_FUENTE_TTL_MS = 10 * 60 * 1000;
  var _notifCache = {};
  function _notifConCacheTtl(id, listFn) {
    return function (range) {
      var hit = _notifCache[id];
      if (hit && (Date.now() - hit.at) < NOTIF_FUENTE_TTL_MS) return hit.evs;
      return Promise.resolve().then(function () { return listFn(range); }).then(function (evs) {
        _notifCache[id] = { at: Date.now(), evs: evs || [] };
        return evs || [];
      }).catch(function () { return []; });
    };
  }

  var _notifCalendarSources = [
    // 1. Plan de trabajo — stub: requiere spec del Excel (mismo TODO que el handler IPC).
    { id: 'plan-trabajo', list: function () { return []; } },
    // 2. Capacitaciones — función ya existente (_leerCapacitacionesDeEmpresa),
    //    con cache TTL (lee el Excel en cada llamada y el tick corre cada 60s).
    (function () {
      var srcCap = _notifPorEmpresaSource('capacitaciones', function (empresa, rango) {
        return _leerCapacitacionesDeEmpresa(empresa, rango.start, rango.end, {});
      });
      srcCap.list = _notifConCacheTtl(srcCap.id, srcCap.list);
      return srcCap;
    })(),
    // 3. Auditoría — impl extraída del puente auditoria-anual (getFases).
    {
      id: 'auditoria',
      list: async function (range) {
        try {
          var resAud = await require('./main/auditoria-anual-bridge')._getFasesImpl(_notifRango(range));
          return (resAud && resAud.success && resAud.data) || [];
        } catch (e) { return []; }
      }
    },
    // 4. Eventos rápidos — impl extraída del bridge (los eventos traen empresa).
    {
      id: 'eventos_rapidos',
      list: async function (range) {
        try {
          var resRap = await require('./main/eventos-rapidos-bridge')._listEventosRapidosImpl(_notifRango(range));
          return (resRap && resRap.success && resRap.data) || [];
        } catch (e) { return []; }
      }
    },
    // 5. Gestaciones — handler exportado del puente (null = todas las empresas;
    //    los eventos traen empresa tras el enriquecimiento del puente).
    {
      id: 'gestaciones',
      list: async function (range) {
        try {
          var resGes = await require('./main/gestacion-bridge')._handlerEventosCalendario(null);
          return (resGes && resGes.success && resGes.data) || [];
        } catch (e) { return []; }
      }
    },
    // 6. Inspecciones — getEventsCalendario exportado (sin empresa → todas).
    {
      id: 'inspecciones',
      list: async function (range) {
        try {
          var resInsp = await require('./main/inspecciones-bridge').getEventsCalendario(_notifRango(range));
          return (resInsp && resInsp.success && resInsp.data) || [];
        } catch (e) { return []; }
      }
    },
    // 7. Mantenimientos — getCalendarEventsAll exportado (sin empresa → todas,
    //    con etiquetado de empresa hecho por el propio puente), con cache TTL
    //    (lee el Excel en cada llamada y el tick corre cada 60s).
    {
      id: 'mantenimiento',
      list: _notifConCacheTtl('mantenimiento', async function (range) {
        try {
          var resMant = await require('./main/mantenimiento-bridge').getCalendarEventsAll(_notifRango(range));
          return (resMant && resMant.success && resMant.data) || [];
        } catch (e) { return []; }
      })
    },
    // 8-12. Recordatorios — funciones extraídas de los handlers inline
    //       (misma lógica fin de semana→lunes, cero duplicación).
    _notifGlobalSource('recordatorio_copasst', _genRecordatorioCopasstEvents),
    _notifGlobalSource('recordatorio_convivencia', _genRecordatorioConvivenciaEvents),
    _notifGlobalSource('recordatorio_presupuesto', _genRecordatorioPresupuestoEvents),
    _notifGlobalSource('recordatorio_afiliacion', _genRecordatorioAfiliacionEvents),
    _notifGlobalSource('recordatorio_inducciones', _genRecordatorioInduccionesEvents)
  ];

  notificationsService.init({
    getDb: getDb,
    getMainWindow: function () { return mainWindow; },
    sources: _notifCalendarSources,
    getEnabledCompanies: function () {
      try {
        var db = getDb();
        // Alcance documentado (Task 5): la conexión de correo es GLOBAL
        // (1 OAuth en config.json; email_connections sin columna company,
        // verificado contra el schema real) — todas las empresas comparten
        // ese buzón. Con ≥1 conexión → todas; sin conexiones → [] (no hay
        // correos que detectar). Las fuentes de calendario no dependen de
        // esto (usan sus propias empresas vía _notifEmpresas).
        var conns = db.prepare('SELECT COUNT(*) AS c FROM email_connections').get();
        if (!conns || !conns.c) return [];
        var rows = db.prepare('SELECT DISTINCT company_key FROM companies').all();
        return rows.map(function (r) { return r.company_key; });
      } catch (e) { return []; }
    },
    emailDetector: createEmailDetector({
      getDb: getDb,
      // Gate real de bandeja: admin o users.bandeja_integrada_enabled=1 del
      // user de la sesión activa (mismo criterio que
      // bandeja-integrada-permissions-bridge; delega en validateSession).
      bandejaEnabledFor: createBandejaGate({ getDb: getDb, validateSession: validateSession }),
      trySync: async function () {
        try {
          var sync = require('./main/email-sync.js');
          if (typeof sync.syncInbox === 'function') {
            await Promise.race([
              sync.syncInbox({ folder: 'INBOX' }),
              new Promise(function (_, rej) { setTimeout(function () { rej(new Error('sync timeout')); }, 120000); })
            ]);
            return true;
          }
        } catch (e) { /* log y seguir con cache local */ }
        return false;
      }
    })
  });
  notificationsService.start(60000);
  ipcMain.handle('notificaciones:setVentana', function (e, payload) {
    payload = payload || {};
    var sess = validateSession(payload.token);
    if (!sess || sess.ok === false) return { success: false, error: 'UNAUTHORIZED' };
    var n = parseInt(payload.ventanaMs, 10);
    if (n > 0) notificationsService.setVentanaMs(n);
    return { success: true, ventanaMs: n };
  });
  sendLog('[MAIN] Notificaciones persistentes: bridge + servicio iniciados (tick 60s)', 'INFO');
} catch (err) {
  sendLog(`[MAIN] Error inicializando notificaciones persistentes: ${err.message}`, 'ERROR');
}

 // 📦658 — Handlers FURAT ya registrados arriba (línea 9698) — bloque duplicado eliminado.

  // Iniciar smart polling de actualizaciones una vez que la app esté lista
  // Esperar 5 segundos para evitar conflictos con la inicialización
  setTimeout(() => {
    sendLog('Iniciando verificación de actualizaciones (smart polling)...', 'INFO');
    scheduleUpdateChecks();
  }, 5000);

  app.on('activate', () => {
    // En macOS, es común volver a crear una ventana en la aplicación cuando
    // se hace clic en el ícono del dock y no hay otras ventanas abiertas.
    // Usamos isWindowCreated para evitar crear ventanas duplicadas
    if ((BrowserWindow.getAllWindows().length === 0 || !mainWindow || mainWindow.isDestroyed()) && !isWindowCreated) {
      createWindow();
    } else if (mainWindow && !mainWindow.isDestroyed()) {
      // Si la ventana existe pero está oculta, mostrarla
      mainWindow.show();
      mainWindow.focus();
    }
  });
});

// Salir cuando todas las ventanas estén cerradas, excepto en macOS.
// Allí, es común que las aplicaciones y su barra de menú permanezcan activas
// hasta que el usuario salga explícitamente con Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// En este archivo puedes incluir el resto del código del proceso principal de tu aplicación.
// También puedes ponerlos en archivos separados y requerirlos aquí.

// =============================================================================
// Handler: Leer datos de ausentismo desde Excel
// =============================================================================
ipcMain.handle('get-ausentismo-data', async (event, companyName) => {
  console.log('========================================');
  console.log(`[AUSENTISMO][MAIN] Handler get-ausentismo-data llamado para empresa: ${companyName}`);
  sendLog(`[DEBUG] Handler get-ausentismo-data llamado para empresa: ${companyName}`);
  sendLog(`[TEST] Este log debería aparecer si el handler se llama.`);

  try {
    // -------------------------------------------------------------------------
    // 1. Cargar configuración
    // -------------------------------------------------------------------------
    const configData = await fsp.readFile(configPath, 'utf8').catch(() => '{}');
    const config = JSON.parse(configData);

    console.log(`[AUSENTISMO][MAIN] Configuración cargada:`);
    console.log(`[AUSENTISMO][MAIN] companyPaths disponibles:`, Object.keys(config.companyPaths || {}));

    // -------------------------------------------------------------------------
    // 2. Obtener la estructura real de la empresa
    // -------------------------------------------------------------------------
    const normalizedCompanyName = companyName.toLowerCase();
    const companyKey = Object.keys(config.companyPaths || {}).find(
      key => key.toLowerCase() === normalizedCompanyName
    );

    console.log(`[AUSENTISMO][MAIN] normalizedCompanyName: ${normalizedCompanyName}`);
    console.log(`[AUSENTISMO][MAIN] companyKey encontrada: ${companyKey || '(NO ENCONTRADA)'}`);

    const companyConfig = companyKey ? config.companyPaths[companyKey] : null;

    if (companyConfig) {
      console.log(`[AUSENTISMO][MAIN] companyConfig para ${companyKey}:`, {
        hasRoot: !!companyConfig.root,
        root: companyConfig.root,
        hasStructure: !!companyConfig.structure,
        hasStructureStructure: !!(companyConfig.structure?.structure)
      });
    } else {
      console.error(`[AUSENTISMO][MAIN] companyConfig es NULL para ${companyKey}`);
    }

    if (!companyConfig || !companyConfig.structure?.structure) {
      const available = Object.keys(config.companyPaths || {});
      const errorMsg = `Empresa "${companyName}" no tiene estructura mapeada. Disponibles: [${available.join(', ')}]`;
      console.error(`[AUSENTISMO][MAIN][ERROR] ${errorMsg}`);
      console.error(`[AUSENTISMO][MAIN][ERROR] companyConfig:`, companyConfig);
      console.log('========================================');
      throw new Error(errorMsg);
    }

    const rootStructure = companyConfig.structure.structure;

    // -------------------------------------------------------------------------
    // 3. Función auxiliar: Buscar carpeta de forma flexible
    // -------------------------------------------------------------------------
    function findDirFlexible(subdirs, target) {
      if (!subdirs) return null;

      const normalizedTarget = target
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim();

      for (const [key, value] of Object.entries(subdirs)) {
        const normalizedKey = key
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/\s+/g, ' ')
          .trim();

        if (normalizedKey === normalizedTarget) {
          return value;
        }
      }

      return null;
    }

    // -------------------------------------------------------------------------
    // 4. Buscar carpeta "3. Gestión de la Salud"
    // -------------------------------------------------------------------------
    const gestionSalud = findDirFlexible(
      rootStructure.subdirectories,
      "3. Gestión de la Salud"
    );

    if (!gestionSalud) {
      const keys = Object.keys(rootStructure.subdirectories || {});
      throw new Error(
        `No se encontró "3. Gestión de la Salud". ` +
        `Carpetas disponibles: [${keys.join(', ')}]`
      );
    }

    // -------------------------------------------------------------------------
    // 5. Buscar el submódulo de ausentismo
    // -------------------------------------------------------------------------
    const ausentismoDir = findDirFlexible(
      gestionSalud.subdirectories,
      "3.3.6 Medición del ausentismo por causa médica"
    );

    if (!ausentismoDir) {
      const keys = Object.keys(gestionSalud.subdirectories || {});
      throw new Error(
        `No se encontró submódulo de ausentismo. ` +
        `Carpetas disponibles: [${keys.join(', ')}]`
      );
    }

    // -------------------------------------------------------------------------
    // 6. Obtener archivos de la carpeta de ausentismo
    // -------------------------------------------------------------------------
    // 📦985 — La lista del config puede venir vacía (el mapeo del 📦866 quitó
    // `files[]`): se resuelve desde el disco cuando eso pasa.
    const allFiles = await resolverArchivosNodo(ausentismoDir);
    
    console.log(`[AUSENTISMO][MAIN] === ARCHIVOS EN LA CARPETA DE AUSENTISMO ===`);
    console.log(`[AUSENTISMO][MAIN] Total de archivos encontrados: ${allFiles.length}`);
    allFiles.forEach((f, idx) => {
      console.log(`  [${idx}] ${f.name} (ext: ${f.extension || 'sin extensión'})`);
    });
    console.log(`[AUSENTISMO][MAIN] ============================================`);
    
    // Filtrar solo archivos .xlsx
    const excelFiles = allFiles.filter(
      f => f.extension?.toLowerCase() === '.xlsx'
    );
    
    console.log(`[AUSENTISMO][MAIN] Archivos .xlsx encontrados: ${excelFiles.length}`);
    excelFiles.forEach((f, idx) => {
      console.log(`  [${idx}] ${f.name}`);
    });
    
    // Buscar específicamente archivos que contengan "PRI" en el nombre
    const priFiles = allFiles.filter(
      f => f.name && f.name.toUpperCase().includes('PRI')
    );
    
    console.log(`[AUSENTISMO][MAIN] Archivos que contienen "PRI" en el nombre: ${priFiles.length}`);
    if (priFiles.length > 0) {
      priFiles.forEach((f, idx) => {
        console.log(`  [${idx}] ${f.name} (ext: ${f.extension || 'sin extensión'})`);
      });
    } else {
      console.log(`[AUSENTISMO][MAIN] ⚠️ NO se encontró ningún archivo con "PRI" en el nombre`);
    }
    
    if (excelFiles.length === 0) {
      throw new Error('No hay archivos .xlsx en la carpeta de ausentismo.');
    }

    // === CORRECCIÓN: Seleccionar el archivo correcto según el propósito ===
    // Para get-ausentismo-data (lista principal), usar el archivo PI-FO-076, NO el PRI.xlsx
    // El PRI.xlsx se usa solo para seguimiento detallado de casos individuales
    
    // Buscar específicamente el archivo PI-FO-076 (ausentismo general)
    const ausentismoGeneralFile = excelFiles.find(
      f => f.name && (f.name.toUpperCase().includes('PI-FO-076') || f.name.toUpperCase().includes('PG-FO-076') || f.name.toUpperCase().includes('GI-FO-076'))
    );
    
    // Si no encuentra PI-FO-076, usar el primer .xlsx que NO sea PRI.xlsx
    const excelFile = ausentismoGeneralFile || excelFiles.find(f => !f.name.toUpperCase().includes('PRI')) || excelFiles[0];
    
    console.log(`[AUSENTISMO][MAIN] Archivo SELECCIONADO: ${excelFile.name}`);
    console.log(`[AUSENTISMO][MAIN] ¿Es archivo de ausentismo general (PI/PG/GI-FO-076)?: ${ausentismoGeneralFile ? '✅ SÍ' : '❌ NO'}`);
    console.log(`[AUSENTISMO][MAIN] Ruta completa: ${excelFile.path}`);
    sendLog(`[DEBUG] Archivo de ausentismo encontrado: ${excelFile.path}`);

    // -------------------------------------------------------------------------
    // 7. Leer archivo Excel
    // -------------------------------------------------------------------------
    const workbook = xlsx.readFile(excelFile.path);
    console.log('[DEBUG] Nombres de hojas en el archivo:', workbook.SheetNames);

    // Buscar la hoja que contiene los datos según el nombre de la empresa
    const normalizedCompanyForSheet = companyName.toLowerCase().replace(/\s+/g, '');
    const sheetName = workbook.SheetNames.find(name =>
      name.toLowerCase().includes(normalizedCompanyForSheet) &&
      name.toLowerCase().includes('2024')
    ) || workbook.SheetNames[0]; // Si no encuentra, usa la primera

    console.log('[DEBUG] Hoja seleccionada:', sheetName);
    const worksheet = workbook.Sheets[sheetName];
    console.log('[DEBUG] !ref de la hoja:', worksheet['!ref']);

    // -------------------------------------------------------------------------
    // 8. Validar que la hoja no esté vacía
    // -------------------------------------------------------------------------
    if (!worksheet['!ref']) {
      sendLog('[WARN] La hoja de cálculo de ausentismo parece estar vacía (sin !ref).');
      return {
        success: true,
        headers: [],
        rows: [],
        filePath: excelFile.path,
        companyName
      };
    }

    // -------------------------------------------------------------------------
    // 9. Leer todos los datos de la hoja
    // -------------------------------------------------------------------------
    const allData = xlsx.utils.sheet_to_json(worksheet, {
      header: 1,
      raw: false,
      defval: null
    });

    console.log('[DEBUG] Total de filas leídas:', allData.length);
    console.log('[DEBUG] Primeras 5 filas:', allData.slice(0, 5));

    sendLog(`[DEBUG] Total de filas en el archivo: ${allData.length}`);
    sendLog(`[DEBUG] Primeras 10 filas: ${JSON.stringify(allData.slice(0, 10))}`);

    if (allData.length > 6) {
      sendLog(`[DEBUG] Fila 7 (índice 6): ${JSON.stringify(allData[6])}`);
    }

    // -------------------------------------------------------------------------
    // 10. Verificar que haya suficientes filas
    // -------------------------------------------------------------------------
    if (allData.length <= 6) {
      sendLog('[WARN] No hay suficientes filas para encontrar el encabezado en la fila 7.');
      return {
        success: true,
        headers: [],
        rows: [],
        filePath: excelFile.path,
        companyName
      };
    }

    // -------------------------------------------------------------------------
    // 11. Extraer encabezado de la fila 7 (índice 6)
    // -------------------------------------------------------------------------
    const headerRowIndex = 6;
    const headers = allData[headerRowIndex];

    // Validar que tenga al menos 4 columnas
    if (!headers || headers.filter(cell => cell !== null).length < 4) {
      sendLog('[WARN] La fila 7 no parece ser un encabezado válido (menos de 4 columnas).');
      return {
        success: true,
        headers: [],
        rows: [],
        filePath: excelFile.path,
        companyName
      };
    }

    sendLog(`[INFO] Encabezado fijo tomado de la fila 7 (índice ${headerRowIndex}).`);
    sendLog(`[DEBUG] Encabezado detectado: ${JSON.stringify(headers)}`);

    // -------------------------------------------------------------------------
    // 12. Filtrar y limitar las filas de datos
    // -------------------------------------------------------------------------
    const minFilledCells = Math.floor(headers.length / 2);
    const rows = allData
      .slice(headerRowIndex + 1)
      .filter(row =>
        row && row.filter(cell => cell !== null).length >= minFilledCells
      );

    // Limitar columnas hasta la columna S (índice 18)
    const maxColumnsToShow = 19; // Columna S = índice 18 (0-based)
    const limitedHeaders = headers.slice(0, maxColumnsToShow);
    const limitedRows = rows.map(row => row.slice(0, maxColumnsToShow));

    sendLog(`[DEBUG] Total de filas filtradas: ${limitedRows.length}`);

    if (limitedRows.length > 0) {
      sendLog(`[DEBUG] Primera fila de datos: ${JSON.stringify(limitedRows[0])}`);
    }

    // -------------------------------------------------------------------------
    // 13. Retornar datos procesados
    // -------------------------------------------------------------------------
    const result = {
      success: true,
      headers: limitedHeaders,
      rows: limitedRows,
      filePath: excelFile.path,
      companyName
    };
    
    console.log('========================================');
    console.log('[AUSENTISMO][MAIN] Datos de ausentismo listos para enviar:');
    console.log(`  - Éxito: ${result.success}`);
    console.log(`  - Encabezados: ${limitedHeaders.length} columnas`);
    console.log(`  - Filas: ${limitedRows.length} registros`);
    console.log(`  - Archivo: ${excelFile.path}`);
    console.log('========================================');

    return result;

  } catch (error) {
    sendLog(`[ERROR] Error crítico en get-ausentismo-data: ${error.message}`, 'ERROR');
    return {
      success: false,
      error: error.message,
      companyName
    };
  }
});

// =============================================================================
// Handler: read-ausentismo-data (Para estadísticas - retorna todos los datos sin filtrar)
//
// 📦459 (2026-07-02) — Modo degradado: cuando el archivo PI-FO-076 no está disponible
// (carpeta no existe / archivo no matchea / archivo corrupto / sin permisos), el
// handler retorna success:true con flags informativos (_missingFile, _missingFileReason)
// en lugar de success:false. Esto permite que las vistas SIGAN funcionando con datos
// de BD cuando sea posible, mostrando banners claros al usuario en vez de romper.
//
// Razones de modo degradado:
//   - folder_missing : la carpeta de ausentismo no existe en la raíz de la empresa
//   - not_found      : la carpeta existe pero ningún archivo matchea PI-FO-076/AUSENTISMO
//   - folder_unreadable: la carpeta existe pero readdir falló (permisos/red)
//   - corrupt        : el archivo existe pero XLSX.readFile() lanzó error
//   - unreadable     : el archivo existe pero no se puede abrir (bloqueado por otra app)
//
// Errores graves (success:false) se reservan para:
//   - empresa sin ruta mapeada en config
//   - JSON de config corrupto irrecuperable
// =============================================================================
ipcMain.handle('read-ausentismo-data', async (event, companyName) => {
  console.log('========================================');
  console.log(`[ESTADISTICAS][MAIN] Handler read-ausentismo-data llamado para empresa: ${companyName}`);
  sendLog(`[ESTADISTICAS] Cargando datos para estadísticas: ${companyName}`, 'INFO');

  // Estructura común para modo degradado — evita repetir el "esqueleto" en cada rama
  const degradedResponse = (reason, expectedDir, expectedFileName, details) => ({
    success: true, // <- true a propósito: la app debe seguir, no romperse
    headers: [],
    rows: [],
    file: null,
    sheet: null,
    _missingFile: true,
    _missingFileReason: reason,
    _expectedDir: expectedDir,
    _expectedFileName: expectedFileName,
    _details: details || null
  });

  try {
    // 1. Cargar configuración
    const configData = await fsp.readFile(configPath, 'utf8').catch(() => '{}');
    const config = JSON.parse(configData);

    // 2. Obtener estructura de la empresa
    const normalizedCompanyName = companyName.toLowerCase();
    const companyKey = Object.keys(config.companyPaths || {}).find(
      key => key.toLowerCase() === normalizedCompanyName
    );

    const companyConfig = companyKey ? config.companyPaths[companyKey] : null;

    if (!companyConfig || !companyConfig.root) {
      // Error grave — la empresa ni siquiera existe en config
      throw new Error(`Empresa "${companyName}" no tiene ruta mapeada`);
    }

    // 3. Calcular carpeta esperada del archivo de ausentismo (PI-FO-076)
    const ausentismoDir = path.join(
      companyConfig.root,
      '3. Gestión de la Salud',
      '3.3.6 Medición del ausentismo por causa médica'
    );
    const expectedFileName = 'PI-FO-076*.xlsx (o cualquier archivo que contenga "AUSENTISMO")';

    // 3a. Verificar primero si la carpeta existe — evita ensuciar logs con stacktraces
    try {
      const dirStat = await fsp.stat(ausentismoDir);
      if (!dirStat.isDirectory()) {
        console.warn(`[ESTADISTICAS] Ruta existe pero no es directorio: ${ausentismoDir}`);
        return degradedResponse('folder_missing', ausentismoDir, expectedFileName,
          `La ruta existe pero no es una carpeta: ${ausentismoDir}`);
      }
    } catch (statErr) {
      if (statErr.code === 'ENOENT') {
        console.warn(`[ESTADISTICAS] Carpeta de ausentismo no existe: ${ausentismoDir}`);
        sendLog(`[WARN] Carpeta de ausentismo no encontrada: ${ausentismoDir}`, 'WARN');
        return degradedResponse('folder_missing', ausentismoDir, expectedFileName,
          'La carpeta de Medición del ausentismo no existe en la raíz de la empresa.');
      }
      // Error de permisos u otro al hacer stat
      console.warn(`[ESTADISTICAS] No se pudo acceder a la carpeta: ${statErr.message}`);
      return degradedResponse('folder_unreadable', ausentismoDir, expectedFileName,
        `Error al acceder a la carpeta: ${statErr.code || statErr.message}`);
    }

    // 3b. Listar archivos de la carpeta
    let files;
    try {
      files = await fsp.readdir(ausentismoDir);
    } catch (readErr) {
      console.warn(`[ESTADISTICAS] readdir falló: ${readErr.message}`);
      return degradedResponse('folder_unreadable', ausentismoDir, expectedFileName,
        `No se pudo listar la carpeta: ${readErr.code || readErr.message}`);
    }

    // 3c. Buscar archivo que matchee el patrón
    const ausentismoFile = files.find(f =>
      f.includes('PI-FO-076') || f.includes('AUSENTISMO')
    );

    if (!ausentismoFile) {
      console.warn(`[ESTADISTICAS] No se encontró archivo PI-FO-076 en ${ausentismoDir}. Archivos vistos: ${files.length}`);
      sendLog(`[WARN] No se encontró PI-FO-076. Archivos en carpeta: ${files.slice(0, 5).join(', ')}${files.length > 5 ? '...' : ''}`, 'WARN');
      return degradedResponse('not_found', ausentismoDir, expectedFileName,
        `Se buscó el patrón "PI-FO-076" o "AUSENTISMO" en el nombre. Se encontraron ${files.length} archivos en la carpeta.`);
    }

    const filePath = path.join(ausentismoDir, ausentismoFile);
    console.log(`[ESTADISTICAS] Archivo encontrado: ${filePath}`);

    // 4. Verificar accesibilidad del archivo antes de intentar leerlo
    try {
      await fsp.access(filePath, fs.constants.R_OK);
    } catch (accErr) {
      console.warn(`[ESTADISTICAS] Archivo no accesible: ${accErr.message}`);
      return degradedResponse('unreadable', ausentismoDir, expectedFileName,
        `El archivo existe pero no se puede leer (puede estar bloqueado por otra app): ${filePath}`);
    }

    // 5. Leer Excel con XLSX — capturar errores de parseo
    let workbook;
    try {
      const XLSX = require('xlsx');
      if (!XLSX) {
        return degradedResponse('xlsx-missing', ausentismoDir, expectedFileName,
          'El módulo xlsx no está disponible. Reinstalá la app o contactá soporte.');
      }
      workbook = XLSX.readFile(filePath);
    } catch (xlsxErr) {
      console.warn(`[ESTADISTICAS] XLSX.readFile() falló: ${xlsxErr.message}`);
      sendLog(`[WARN] Archivo de ausentismo corrupto o ilegible: ${filePath} — ${xlsxErr.message}`, 'WARN');
      return degradedResponse('corrupt', ausentismoDir, expectedFileName,
        `No se pudo parsear el Excel: ${xlsxErr.message}. El archivo puede estar corrupto o tener un formato no soportado.`);
    }

    // 6. Obtener hoja del año actual (o la primera que tenga datos)
    const sheetName = workbook.SheetNames.find(name =>
      name.includes(companyKey ? companyKey.toUpperCase() : '2024')
    ) || workbook.SheetNames[0];

    if (!sheetName) {
      console.warn(`[ESTADISTICAS] Workbook sin hojas: ${filePath}`);
      return degradedResponse('corrupt', ausentismoDir, expectedFileName,
        'El archivo Excel no contiene hojas.');
    }

    const sheet = workbook.Sheets[sheetName];
    const rawData = XLSX.utils.sheet_to_json(sheet, { header: 1 });

    // 7. Encontrar encabezados (primera fila con "NOMBRE" o "CEDULA")
    let headerRowIndex = 0;
    for (let i = 0; i < Math.min(rawData.length, 20); i++) {
      const row = rawData[i];
      if (row && row.some(cell => cell && (String(cell).includes('NOMBRE') || String(cell).includes('CEDULA')))) {
        headerRowIndex = i;
        break;
      }
    }

    // 📦459 — Guard: si no se encontraron headers reconocibles, devolver modo degradado
    // (antes esto devolvía headers vacíos sin avisar — fuente de bugs silenciosos)
    const detectedHeaders = rawData[headerRowIndex] || [];
    const hasValidHeader = detectedHeaders.some(h => h && String(h).trim() !== '');
    if (!hasValidHeader && rawData.length > 0) {
      console.warn(`[ESTADISTICAS] No se detectaron headers válidos en ${filePath} (hoja: ${sheetName})`);
      return degradedResponse('corrupt', ausentismoDir, expectedFileName,
        `No se reconocieron encabezados (NOMBRE/CÉDULA) en la hoja "${sheetName}". El formato del archivo puede haber cambiado.`);
    }

    const headers = detectedHeaders.map(h => h ? String(h).trim() : '');
    const dataRows = rawData.slice(headerRowIndex + 1);

    console.log(`[ESTADISTICAS] Headers: ${headers.length} columnas`);
    console.log(`[ESTADISTICAS] Data rows: ${dataRows.length} filas`);

    // 8. Retornar datos exitosos
    return {
      success: true,
      headers,
      rows: dataRows,
      file: filePath,
      sheet: sheetName,
      _missingFile: false
    };

  } catch (error) {
    // Solo errores graves llegan aquí (empresa sin mapear, JSON de config corrupto, etc.)
    console.error('[ESTADISTICAS] Error grave en read-ausentismo-data:', error);
    sendLog(`[ERROR] Error grave en read-ausentismo-data: ${error.message}`, 'ERROR');
    return {
      success: false,
      error: error.message,
      _unexpected: true
    };
  }
});

// =============================================================================
// Handlers: update-ausentismo-row + delete-ausentismo-row
// Mismo patrón que `procesar-ausentismo` (form de registro): delega la
// lectura/escritura del Excel a `actualizar_ausentismo.py` con openpyxl.
// Beneficios:
//   - openpyxl preserva formato visual (fórmulas, estilos) que XLSX.writeFile a veces rompe
//   - match_header tolera "GENERO" / "GÉNERO" / "SEXO", mayúsculas, tildes
//   - Búsqueda de hoja robusta: f"{empresa} 2024" → contiene empresa → contiene "2024" → primera
//   - Headers de fila 7 hardcoded (donde realmente están en ASEL, no en fila 0)
// =============================================================================

// Mapeo de keys del Excel (lo que envía el renderer) a keys snake_case
// (lo que espera actualizar_incapacidad en Python).
const AUS_KEY_MAP = {
  'GENERO': 'genero',
  'CLASE DE INCAPACIDAD': 'clase_incapacidad',
  'TIPO DE INCAPACIDAD': 'tipo_incapacidad',
  'CODIGO': 'codigo',
  'F. INICIO': 'fecha_inicio',
  'F. FIN': 'fecha_finalizacion',
  'DESCRIPCION': 'descripcion',  // Sin tilde (mismo formato que el header del Excel)
};

// Helper: spawn Python con un comando del script actualizar_ausentismo.py.
// Mismo patrón que `procesar-ausentismo` (main.js:11204).
function spawnAusentismoPython(comando, args) {
  const { spawn } = require('child_process');
  const scriptPath = getPythonScriptPath('actualizar_ausentismo.py');
  if (!fs.existsSync(scriptPath)) {
    return Promise.reject(new Error(`Script de Python no encontrado: ${scriptPath}`));
  }
  return getPython().then((pythonPath) => new Promise((resolve, reject) => {
    const python = spawn(pythonPath, [scriptPath, comando, ...args], {
      cwd: path.dirname(scriptPath),
      env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
      windowsHide: true,
    });
    let buffer = '';
    python.stdout.on('data', (data) => {
      buffer += data.toString();
      const lines = buffer.split('\n');
      buffer = lines.pop();
      lines.forEach((line) => {
        line = line.trim();
        if (!line) return;
        try {
          const obj = JSON.parse(line);
          if (obj.type === 'log') {
            console.log(`[AUS-Python] ${obj.message}`);
          } else if (obj.type === 'result') {
            resolve(obj.payload);
          }
        } catch (e) { /* línea no JSON, ignorar */ }
      });
    });
    python.stderr.on('data', (data) => {
      console.error(`[AUS-Python STDERR] ${data.toString()}`);
    });
    python.on('close', () => {
      if (buffer?.trim()) {
        try {
          const last = JSON.parse(buffer.trim());
          if (last.type === 'result') return resolve(last.payload);
        } catch { /* ignore */ }
      }
      resolve({ success: false, error: 'Proceso Python cerrado sin resultado.' });
    });
    python.on('error', (err) => {
      console.error(`[AUS-Python] Error al iniciar: ${err.message}`);
      reject(err);
    });
  }));
}

ipcMain.handle('update-ausentismo-row', async (event, payload) => {
  const { companyName, rowIndex, fields } = payload || {};
  console.log(`[AUS-EDIT] === INICIO === empresa=${companyName} rowIndex=${rowIndex} fields=${JSON.stringify(Object.keys(fields || {}))}`);

  try {
    if (!companyName || typeof rowIndex !== 'number' || !fields || typeof fields !== 'object') {
      return { success: false, error: 'Parámetros inválidos (companyName, rowIndex, fields requeridos).' };
    }

    // 1. Misma búsqueda de archivo que el form de registro (obtenerRutaAusentismo)
    const filePath = await obtenerRutaAusentismo(companyName);
    console.log(`[AUS-EDIT] Archivo: ${filePath}`);

    // 2. Mapear keys del Excel → snake_case para Python
    const datosSnake = {};
    for (const [excelKey, snakeKey] of Object.entries(AUS_KEY_MAP)) {
      if (excelKey in fields) datosSnake[snakeKey] = fields[excelKey] ?? '';
    }
    console.log(`[AUS-EDIT] Datos normalizados: ${JSON.stringify(datosSnake)}`);

    // 3. Spawn Python con actualizar_incapacidad
    return await spawnAusentismoPython('actualizar_incapacidad', [
      companyName,
      filePath,
      String(rowIndex),
      JSON.stringify(datosSnake),
    ]);
  } catch (err) {
    console.error('[AUS-EDIT] ❌ Error:', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('delete-ausentismo-row', async (event, payload) => {
  const { companyName, rowIndex } = payload || {};
  console.log(`[AUS-DEL] === INICIO === empresa=${companyName} rowIndex=${rowIndex}`);

  try {
    if (!companyName || typeof rowIndex !== 'number') {
      return { success: false, error: 'Parámetros inválidos (companyName y rowIndex requeridos).' };
    }

    // 1. Misma búsqueda de archivo que el form de registro
    const filePath = await obtenerRutaAusentismo(companyName);
    console.log(`[AUS-DEL] Archivo: ${filePath}`);

    // 2. Spawn Python con eliminar_incapacidad
    return await spawnAusentismoPython('eliminar_incapacidad', [
      companyName,
      filePath,
      String(rowIndex),
    ]);
  } catch (err) {
    console.error('[AUS-DEL] ❌ Error:', err);
    return { success: false, error: err.message };
  }
});

// =============================================================================
// 📦1230 — Registro Estadístico (3.2.3): la carpeta del submódulo y el Excel
// que se lee. El archivo puede ser el de la empresa o el que baja del portal de
// la ARL Colmena (que cae en la subcarpeta "ARL Colmena").
// =============================================================================

/**
 * 📍 La carpeta del 3.2.3 de la empresa: donde vive el Excel que se lee
 * y donde tiene que caer el que exporta la ARL.
 */
async function carpetaRegistroEstadistico(companyName) {
  const configData = await fsp.readFile(configPath, 'utf8').catch(() => '{}');
  const config = JSON.parse(configData);
  const normalizedInput = (companyName || '').toLowerCase();
  const companyKey = Object.keys(config.companyPaths || {}).find(
    key => key.toLowerCase() === normalizedInput
  );
  const companyConfig = companyKey ? config.companyPaths[companyKey] : null;
  if (!companyConfig || !companyConfig.root) return null;

  const gestionSaludDir = path.join(companyConfig.root, '3. Gestión de la Salud');
  let gestionEntries;
  try {
    gestionEntries = await fsp.readdir(gestionSaludDir);
  } catch (err) {
    return null;
  }
  const folder = gestionEntries.find(f => f.startsWith('3.2.3'));
  if (!folder) return null;
  return path.join(gestionSaludDir, folder);
}

/**
 * 📍 El Excel que se lee. Primero el que baja de la ARL (la subcarpeta
 * "ARL Colmena", que es el que el owner acaba de exportar); si no hay ninguno,
 * el que la empresa tiene en la raíz del 3.2.3. Dentro de cada carpeta se
 * toma el más reciente (aí se leen los temporales de Excel).
 */
async function buscarExcelRegistroEstadistico(submoduleDir, rutaPreferida) {
  const CARPETA_ARL = 'ARL Colmena';

  // 📦1238: si el renderer manda la ruta exacta del Excel que se acaba de
  // descargar de la ARL, se lee ESA (existe, es .xls/.xlsx y no es temporal).
  // Asi no depende de que su mtime siga siendo el mas nuevo de la carpeta.
  // 📦1247: la ruta tiene que estar DENTRO de la carpeta 3.2.3 de ESTA
  // empresa: un aviso de otra empresa no puede hacer que la tabla muestre
  // el Excel ajeno.
  if (rutaPreferida) {
    try {
      const abs = path.resolve(String(rutaPreferida));
      const raiz = path.resolve(submoduleDir);
      const rel = path.relative(raiz, abs);
      if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) {
        const nombre = path.basename(abs);
        if (/\.(xlsx|xls)$/i.test(nombre) && !nombre.startsWith('~$')) {
          const info = await fsp.stat(abs);
          if (info && info.isFile()) return { ruta: abs, origen: 'descarga' };
        }
      }
    } catch (err) { /* la ruta exacta ya no existe: se busca la mas reciente */ }
  }

  const masRecientes = async function (dir) {
    let entries = [];
    try { entries = await fsp.readdir(dir); } catch (err) { return []; }
    const info = [];
    for (const f of entries) {
      // 📦 1231: la ARL exporta .xls (medido), no solo .xlsx.
      if (!/\.(xlsx|xls)$/i.test(f)) continue;
      if (f.startsWith('~$')) continue;   // archivo temporal de Excel abierto
      let mtime = 0;
      try { mtime = (await fsp.stat(path.join(dir, f))).mtimeMs; } catch (err) { mtime = 0; }
      info.push({ nombre: f, mtime: mtime });
    }
    info.sort((a, b) => b.mtime - a.mtime);
    return info;
  };

  const carpetaArl = path.join(submoduleDir, CARPETA_ARL);
  const deArl = await masRecientes(carpetaArl);
  if (deArl.length) {
    return { ruta: path.join(carpetaArl, deArl[0].nombre), origen: 'arl' };
  }
  const deRaiz = await masRecientes(submoduleDir);
  if (deRaiz.length) {
    return { ruta: path.join(submoduleDir, deRaiz[0].nombre), origen: 'empresa' };
  }
  return null;
}

// La carpeta donde el Excel de la ARL tiene que caer (la usa el 3.2.3 para
// preparar la descarga antes de abrir el portal).
ipcMain.handle('registro-estadistico:carpeta', async (event, { companyName }) => {
  try {
    const dir = await carpetaRegistroEstadistico(companyName);
    if (!dir) {
      return {
        success: false,
        error: { code: 'FOLDER_NOT_FOUND', message: 'No se encontro la carpeta 3.2.3 de la empresa' }
      };
    }
    return {
      success: true,
      data: { ruta: dir, subcarpetaArl: path.join(dir, 'ARL Colmena') }
    };
  } catch (error) {
    console.error('[REGISTRO-EST] Error buscando la carpeta:', error.message);
    return { success: false, error: { code: error.code || 'READ_ERROR', message: error.message } };
  }
});

ipcMain.handle('registro-estadistico:cargar-datos', async (event, params) => {
  const { companyName, ruta } = params || {};
  console.log('[REGISTRO-EST] Handler llamado para empresa:', companyName);
  try {
    const submoduleDir = await carpetaRegistroEstadistico(companyName);
    if (!submoduleDir) {
      console.warn('[REGISTRO-EST] Empresa "' + companyName + '" sin carpeta 3.2.3');
      return { success: true, data: [], isEmpty: true, reason: 'FOLDER_NOT_FOUND' };
    }

    const excel = await buscarExcelRegistroEstadistico(submoduleDir, ruta);
    if (!excel) {
      console.log('[REGISTRO-EST] No se encontro archivo .xlsx o .xls en:', submoduleDir);
      return { success: true, data: [], isEmpty: true, reason: 'FILE_NOT_FOUND' };
    }

    console.log('[REGISTRO-EST] Leyendo (' + excel.origen + '):', excel.ruta);
    const leido = leerRegistroEstadistico(excel.ruta);
    if (!leido.success) {
      return { success: false, error: leido.error };
    }

    console.log('[REGISTRO-EST] Registros parseados: ' + leido.registros.length + ' de ' + excel.ruta);
    return {
      success: true,
      data: leido.registros,
      isEmpty: leido.registros.length === 0,
      file: path.basename(excel.ruta),
      // 📦 1231: la ruta completa (el owner necesita saber DONDE quedo).
      ruta: excel.ruta,
      origen: excel.origen,
      avisos: leido.avisos,
      omitidos: leido.omitidos
    };

  } catch (error) {
    console.error('[REGISTRO-EST] Error:', error.message);
    return { success: false, error: { code: error.code || 'READ_ERROR', message: error.message } };
  }
});

// =============================================================================
// Handler: Leer datos del PRI.xlsx (hoja "Casos en seguimiento")
// =============================================================================
ipcMain.handle('get-pri-seguimiento-data', async (event, companyName) => {
  console.log('========================================');
  console.log(`[PRI][MAIN] Handler get-pri-seguimiento-data llamado para empresa: ${companyName}`);
  
  try {
    // -------------------------------------------------------------------------
    // 1. Cargar configuración
    // -------------------------------------------------------------------------
    const configData = await fsp.readFile(configPath, 'utf8').catch(() => '{}');
    const config = JSON.parse(configData);

    // -------------------------------------------------------------------------
    // 2. Obtener la estructura real de la empresa
    // -------------------------------------------------------------------------
    const normalizedCompanyName = companyName.toLowerCase();
    const companyKey = Object.keys(config.companyPaths || {}).find(
      key => key.toLowerCase() === normalizedCompanyName
    );

    const companyConfig = companyKey ? config.companyPaths[companyKey] : null;

    if (!companyConfig || !companyConfig.structure?.structure) {
      const available = Object.keys(config.companyPaths || {});
      throw new Error(`Empresa "${companyName}" no tiene estructura mapeada. Disponibles: [${available.join(', ')}]`);
    }

    const rootStructure = companyConfig.structure.structure;

    // -------------------------------------------------------------------------
    // 3. Función auxiliar: Buscar carpeta de forma flexible
    // -------------------------------------------------------------------------
    function findDirFlexible(subdirs, target) {
      if (!subdirs) return null;

      const normalizedTarget = target
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim();

      for (const [key, value] of Object.entries(subdirs)) {
        const normalizedKey = key
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/\s+/g, ' ')
          .trim();

        if (normalizedKey === normalizedTarget) {
          return value;
        }
      }

      return null;
    }

    // -------------------------------------------------------------------------
    // 4. Buscar carpeta "3. Gestión de la Salud"
    // -------------------------------------------------------------------------
    const gestionSalud = findDirFlexible(rootStructure.subdirectories, "3. Gestión de la Salud");

    if (!gestionSalud) {
      throw new Error(`No se encontró "3. Gestión de la Salud".`);
    }

    // -------------------------------------------------------------------------
    // 5. Buscar el submódulo de ausentismo
    // -------------------------------------------------------------------------
    const ausentismoDir = findDirFlexible(gestionSalud.subdirectories, "3.3.6 Medición del ausentismo por causa médica");

    if (!ausentismoDir) {
      throw new Error(`No se encontró submódulo de ausentismo.`);
    }

    // -------------------------------------------------------------------------
    // 6. Buscar específicamente el archivo PRI.xlsx
    // -------------------------------------------------------------------------
    // 📦985 — Se resuelve desde el disco cuando el config no trae la lista.
    const allFiles = await resolverArchivosNodo(ausentismoDir);
    const priFile = allFiles.find(
      f => f.name && f.name.toUpperCase() === 'PRI.XLSX' && f.extension?.toLowerCase() === '.xlsx'
    );

    if (!priFile) {
      // Listar archivos disponibles para debug
      console.log(`[PRI][MAIN] Archivos en la carpeta:`, allFiles.map(f => f.name));
      throw new Error(`No se encontró el archivo PRI.xlsx en la carpeta de ausentismo.`);
    }

    console.log(`[PRI][MAIN] ✅ Archivo PRI.xlsx encontrado: ${priFile.path}`);

    // -------------------------------------------------------------------------
    // 7. Leer archivo PRI.xlsx
    // -------------------------------------------------------------------------
    const workbook = xlsx.readFile(priFile.path);
    console.log('[PRI][MAIN] Nombres de hojas en PRI.xlsx:', workbook.SheetNames);

    // Buscar la hoja "Casos en seguimiento"
    const sheetName = workbook.SheetNames.find(name => 
      name.toLowerCase().includes('casos en seguimiento') ||
      name.toLowerCase().includes('casos') ||
      name.toLowerCase().includes('seguimiento')
    );

    if (!sheetName) {
      throw new Error(`No se encontró la hoja "Casos en seguimiento" en PRI.xlsx. Hojas disponibles: ${workbook.SheetNames.join(', ')}`);
    }

    console.log(`[PRI][MAIN] Hoja seleccionada: ${sheetName}`);
    const worksheet = workbook.Sheets[sheetName];
    console.log('[PRI][MAIN] !ref de la hoja:', worksheet['!ref']);

    // -------------------------------------------------------------------------
    // 8. Leer todos los datos de la hoja
    // -------------------------------------------------------------------------
    const allData = xlsx.utils.sheet_to_json(worksheet, {
      header: 1,
      raw: false,
      defval: null
    });

    console.log(`[PRI][MAIN] Total de filas leídas: ${allData.length}`);

    // -------------------------------------------------------------------------
    // 9. Buscar encabezados (adaptar según la estructura del PRI)
    // -------------------------------------------------------------------------
    // El PRI tiene una estructura diferente - buscar la fila con encabezados
    let headerRowIndex = -1;
    for (let i = 0; i < Math.min(20, allData.length); i++) {
      const row = allData[i];
      if (row && row.some(cell => cell && cell.toString().toLowerCase().includes('identificación') || cell && cell.toString().toLowerCase().includes('nombre') || cell && cell.toString().toLowerCase().includes('cedula'))) {
        headerRowIndex = i;
        break;
      }
    }

    if (headerRowIndex === -1) {
      // Si no encuentra encabezados, usar la fila 1 como fallback
      headerRowIndex = 0;
    }

    console.log(`[PRI][MAIN] Fila de encabezados encontrada en índice: ${headerRowIndex}`);
    const headers = allData[headerRowIndex];
    console.log(`[PRI][MAIN] Encabezados:`, headers);

    // -------------------------------------------------------------------------
    // 10. Extraer datos (filas después del encabezado)
    // -------------------------------------------------------------------------
    const rows = allData.slice(headerRowIndex + 1).filter(row => 
      row && row.some(cell => cell !== null && cell !== undefined && cell !== '')
    );

    console.log(`[PRI][MAIN] Total de registros: ${rows.length}`);

    // -------------------------------------------------------------------------
    // 11. Retornar datos procesados
    // -------------------------------------------------------------------------
    let result = {
      success: true,
      headers: headers || [],
      rows: rows,
      filePath: priFile.path,
      sheetName: sheetName,
      companyName
    };

    // -------------------------------------------------------------------------
    // 📦701-fix6 — Combinar también con casos de la BD (kair.db)
    // Los casos guardados en SQLite (como el flujo nuevo de seguimiento de
    // incapacidades) NO están en PRI.xlsx. Si no los incluimos, el informe
    // no los muestra. Aquí consultamos la BD y los convertimos al formato
    // de array del Excel, insertándolos al final.
    // -------------------------------------------------------------------------
    try {
        const segInc = require('./main/seguimiento-incapacidad-bridge');
        // Necesitamos acceso a la BD. Usar la misma conexión que el bridge.
        const dbInstance = require('./main/db-instance').getDb();
        if (dbInstance) {
            const casosBd = dbInstance.prepare(
                'SELECT * FROM seguimiento_incapacidad_caso WHERE empresa_id = ? ORDER BY actualizado_en DESC'
            ).all(companyKey || companyName);

            // Set de cédulas ya presentes en el Excel (normalizadas)
            const cedulasEnExcel = new Set();
            // Mapeo de índice de columna por header
            const colIdx = {};
            (headers || []).forEach((h, i) => {
                if (h) colIdx[String(h).toLowerCase().trim()] = i;
            });
            const idxCedula = colIdx['numero de documento de identidad'] !== undefined
                ? colIdx['numero de documento de identidad']
                : colIdx['número de documento de identidad'] !== undefined
                    ? colIdx['número de documento de identidad']
                    : colIdx['cedula'] !== undefined ? colIdx['cedula'] : -1;
            if (idxCedula >= 0) {
                for (const row of rows) {
                    const ced = String(row[idxCedula] || '').replace(/[^0-9]/g, '');
                    if (ced) cedulasEnExcel.add(ced);
                }
            }

            // 📦701-fix7 — Calcular índices de columnas de seguimientos (fecha + descripción)
            // El Excel tiene "SEGUIMIENTO N" en una columna y la descripción en la SIGUIENTE
            // columna (sin header propio). Hay que llenar ambas manualmente.
            const segFechaIdx = []; // Array de índices de columnas para fecha
            for (let n = 1; n <= 5; n++) {
                const idxFecha = colIdx[`seguimiento ${n}`];
                segFechaIdx.push(idxFecha !== undefined ? idxFecha : -1);
            }

            // Convertir cada caso de BD a formato de array
            let casosBdAgregados = 0;
            for (const caso of casosBd) {
                const cedLimpia = String(caso.cedula || '').replace(/[^0-9]/g, '');
                if (!cedLimpia || cedulasEnExcel.has(cedLimpia)) continue;

                // 📦701-fix7 — Consultar seguimientos de la tabla seguimiento_incapacidad_registro
                // (antes se leía caso.seguimientos que NO existe — los seguimientos están en
                // una tabla aparte con FK al caso)
                let seguimientosBd = [];
                try {
                    seguimientosBd = dbInstance.prepare(
                        'SELECT fecha, descripcion FROM seguimiento_incapacidad_registro ' +
                        'WHERE caso_id = ? AND empresa_id = ? ' +
                        "AND (tipo = 'seguimiento' OR tipo IS NULL) " +
                        'ORDER BY fecha ASC, creado_en ASC'
                    ).all(caso.id, caso.empresa_id);
                } catch (segErr) {
                    console.warn(`[PRI][MAIN] No se pudieron leer seguimientos para caso ${caso.id}:`, segErr.message);
                }

                // Crear un row con null en todas las columnas
                const totalCols = (headers || []).length;
                const newRow = new Array(totalCols).fill(null);
                // Llenar las columnas conocidas según el mapeo
                const mapear = (header, value) => {
                    const i = colIdx[header];
                    if (i !== undefined && value !== null && value !== undefined && value !== '') {
                        newRow[i] = value;
                    }
                };
                // Identificación
                mapear('item', casosBdAgregados + 1);
                mapear('tipo de evento at/el', caso.tipo_evento);
                mapear('nombre trabajador', caso.nombre);
                mapear('numero de documento de identidad', caso.cedula);
                mapear('número de documento de identidad', caso.cedula);
                mapear('género', caso.genero);
                mapear('genero', caso.genero);
                mapear('edad', caso.edad);
                mapear('sede/area', caso.area);
                mapear('sede/área', caso.area);
                mapear('cargo', caso.cargo);
                mapear('eps', caso.eps);
                mapear('afp', caso.afp);
                mapear('días incapacidad acumulados', caso.dias_acumulados);
                mapear('fecha de inicio de incapacidad', caso.fecha_inicio);
                mapear('fecha de finalización de incapacidad', caso.fecha_fin);
                mapear('cie-10 de la incapacidad temporal dx 1', caso.codigo_cie10);
                mapear('diagnostico', caso.descripcion_diagnostico);
                mapear('origen incapacidad dx 1', caso.origen_dx1 || '');
                // 📦701-fix7 — Segimientos: fecha en colIdx[`seguimiento N`], descripción en colIdx + 1
                if (seguimientosBd && seguimientosBd.length > 0) {
                    seguimientosBd.forEach((seg, i) => {
                        if (i >= 5) return; // Máximo 5 slots en el Excel
                        const idxFecha = segFechaIdx[i];
                        if (idxFecha === undefined || idxFecha < 0) return;
                        // 📦701-fix7 — Enviar fecha en formato YYYY-MM-DD (nativo)
                        // El formatDate() del renderer lo convierte a DD/MM/YYYY.
                        // Si mandamos DD/MM/YYYY, el new Date() no lo parsea → "Invalid Date".
                        if (seg.fecha) {
                            newRow[idxFecha] = seg.fecha;
                        }
                        // Descripción va en la columna SIGUIENTE (no tiene header propio)
                        const idxDesc = idxFecha + 1;
                        if (idxDesc < totalCols && seg.descripcion) {
                            newRow[idxDesc] = seg.descripcion;
                        }
                    });
                }
                // Cierre
                mapear('fecha de cierre', caso.fecha_cierre);
                mapear('motivo de cierre', caso.motivo_cierre);
                mapear('origen del caso', caso.origen_caso);
                mapear('recomendaciones laborales vigentes', caso.recomendaciones_laborales);

                result.rows.push(newRow);
                cedulasEnExcel.add(cedLimpia);
                casosBdAgregados++;
                console.log(`[PRI][MAIN] 📦701-fix7 — Caso BD ${caso.nombre} (${cedLimpia}) con ${seguimientosBd.length} seguimientos`);
            }
            console.log(`[PRI][MAIN] 📦701-fix6 — Casos de BD agregados al informe: ${casosBdAgregados}`);
        }
    } catch (bdErr) {
        console.warn('[PRI][MAIN] No se pudieron cargar casos de BD para el informe (no crítico):', bdErr.message);
    }

    console.log('========================================');
    console.log('[PRI][MAIN] Datos del PRI listos para enviar:');
    console.log(`  - Éxito: ${result.success}`);
    console.log(`  - Encabezados: ${result.headers.length} columnas`);
    console.log(`  - Filas: ${result.rows.length} registros`);
    console.log(`  - Archivo: ${result.filePath}`);
    console.log(`  - Hoja: ${result.sheetName}`);
    console.log('========================================');

    return result;

  } catch (error) {
    console.error('[PRI][MAIN][ERROR] Error crítico en get-pri-seguimiento-data:', error);
    sendLog(`[ERROR] Error en get-pri-seguimiento-data: ${error.message}`, 'ERROR');
    return {
      success: false,
      error: error.message,
      companyName
    };
  }
});

// ===============================
// 🔍 Manejador para buscar empleado por cédula
// ===============================
ipcMain.handle('buscar-empleado-por-cedula', async (event, { cedula, empresa }) => {
  const { spawn } = require('child_process');
  const path = require('path');

  const scriptPath = getPythonScriptPath('actualizar_ausentismo.py');

  // Verificar que el script existe
  if (!fs.existsSync(scriptPath)) {
    sendLog(`[Python Empleado - ERROR] Script no encontrado: ${scriptPath}`, 'ERROR');
    return { success: false, error: `Script de Python no encontrado: ${scriptPath}` };
  }

  return new Promise((resolve, reject) => {
    sendLog(`IPC: buscar-empleado-por-cedula recibido. Empresa: ${empresa}, Cédula: ${cedula}`);

    // Obtener Python path correcto
    getPython().then(pythonPath => {
      const python = spawn(pythonPath, [scriptPath, 'buscar_empleado', cedula, empresa], {
        cwd: path.dirname(scriptPath),
        env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
        windowsHide: true
      });

      let buffer = '';

      python.stdout.on('data', (data) => {
        buffer += data.toString();
        const lines = buffer.split('\n');
        buffer = lines.pop();
        lines.forEach(line => {
          line = line.trim();
          if (!line) return;

          try {
            const obj = JSON.parse(line);
            if (obj.type === 'log') {
              sendLog(`[Python Empleado] ${obj.message}`, 'INFO');
            } else if (obj.type === 'result') {
              resolve(obj.payload);
            }
          } catch (e) {
            sendLog(`[Python Empleado - RAW] ${line}`, 'DEBUG');
          }
        });
      });

      python.stderr.on('data', (data) => {
        sendLog(`[Python Empleado - STDERR] ${data.toString()}`, 'ERROR');
      });

      python.on('close', (code) => {
        sendLog(`[Python Empleado] Proceso cerrado con código ${code}`);
        if (buffer?.trim()) {
          try {
            const last = JSON.parse(buffer.trim());
            if (last.type === 'result') return resolve(last.payload);
          } catch { /* Ignorar errores menores */ }
        }
        resolve({ success: false, error: 'Proceso cerrado sin resultado.' });
      });

      python.on('error', (err) => {
        sendLog(`Error al iniciar proceso Python para buscar empleado: ${err.message}`, 'CRITICAL');
        reject(err);
      });
    }).catch(pyErr => {
      sendLog(`Python no disponible para buscar empleado: ${pyErr.message}`, 'ERROR');
      resolve({ success: false, error: 'Python no está instalado. Instale Python 3.10-3.12 desde python.org' });
    });
  });
});

// Manejador para buscar descripción de CIE-10
ipcMain.handle('buscar-cie10-descripcion', async (event, { companyName, cie10Code }) => {
  sendLog(`[MAIN] Handler buscar-cie10-descripcion llamado para empresa: ${companyName}, código: ${cie10Code}`);

  try {
    const ausentismoFiles = {
      "TEMPOACTIVA": "G:/Mi unidad/2. Trabajo/1. SG-SST/2. Temporales Comfa/1. Tempoactiva Est SAS/3. Gestión de la Salud/3.3.6 Medición del ausentismo por causa médica/GI-FO-076 AUSENTISMO POR ARL Y EPS 2024.xlsx",
      "TEMPOSUM": "G:/Mi unidad/2. Trabajo/1. SG-SST/2. Temporales Comfa/2. Temposum Est SAS/3. Gestión de la Salud/3.3.6 Medición del ausentismo por causa médica/3 AUSENTISMO POR ARL Y EPS (TEMPOSUM) 2024.XLSX",
      "ASEPLUS": "G:/Mi unidad/2. Trabajo/1. SG-SST/2. Temporales Comfa/3. Aseplus/3. Gestión de la Salud/3.3.6 Medición del ausentismo por causa médica/PI-FO-076 AUSENTISMO POR ARL Y EPS (ASEPLUS).XLSX",
      "ASEL": "G:/Mi unidad/2. Trabajo/1. SG-SST/19. Asel S.A.S/3. Gestión de la Salud/3.3.6 Medición del ausentismo por causa médica/A-FR-31 Ausentismo Laboral.xlsx"
    };

    const excelFilePath = ausentismoFiles[companyName.toUpperCase()];

    if (!excelFilePath) {
      throw new Error(`No se encontró la ruta del archivo de ausentismo para la empresa: ${companyName}`);
    }

    sendLog(`[MAIN] Usando ruta directa para el archivo de ausentismo: ${excelFilePath}`);

    if (!fs.existsSync(excelFilePath)) {
      throw new Error(`El archivo de ausentismo no se encontró en la ruta esperada: ${excelFilePath}`);
    }

    // --- Ahora, llamar al script de Python ---
    let pythonPath;
    try {
      pythonPath = await getPython();
    } catch (pyError) {
      throw new Error('Python no está instalado. Instale Python 3.10-3.12 desde python.org');
    }

    const scriptPath = getPythonScriptPath('actualizar_ausentismo.py');

    // Verificar que el script existe
    if (!fs.existsSync(scriptPath)) {
      throw new Error(`Script de Python no encontrado: ${scriptPath}`);
    }

    const pythonProcess = spawn(pythonPath, [scriptPath, 'buscar_cie10', excelFilePath, cie10Code], {
      cwd: path.dirname(scriptPath),
      env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
      windowsHide: true
    });

    return new Promise((resolve, reject) => {
      let buffer = '';
      pythonProcess.stdout.on('data', (data) => {
        buffer += data.toString();
        const lines = buffer.split('\n');
        buffer = lines.pop();
        lines.forEach((line) => {
          line = line.trim();
          if (!line) return;
          try {
            const obj = JSON.parse(line);
            if (obj.type === 'log') {
              sendLog(`[Python CIE-10] ${obj.message}`);
            } else if (obj.type === 'result') {
              sendLog('[Python CIE-10] Resultado recibido.');
              resolve(obj.payload);
            }
          } catch (err) {
            sendLog(`[Python CIE-10 - RAW] ${line}`, 'DEBUG');
          }
        });
      });

      pythonProcess.stderr.on('data', (data) => {
        sendLog(`[Python CIE-10 - STDERR] ${data.toString()}`, 'ERROR');
      });

      pythonProcess.on('close', (code) => {
        sendLog(`[Python CIE-10] Proceso cerrado con código ${code}`);
        if (buffer && buffer.trim()) {
          try {
            const last = JSON.parse(buffer.trim());
            if (last.type === 'result') return resolve(last.payload);
          } catch (e) { /* ignore */ }
        }
        resolve({ success: false, error: 'No se recibió resultado del script de Python.' });
      });

      pythonProcess.on('error', (err) => {
        sendLog(`Error al iniciar proceso Python para CIE-10: ${err.message}`, 'CRITICAL');
        reject(err);
      });
    });

  } catch (error) {
    sendLog(`[MAIN] Error crítico en buscar-cie10-descripcion: ${error.message}`, 'ERROR');
    return { success: false, error: error.message };
  }
});

async function obtenerRutaAusentismo(companyName) {
  const configData = await fsp.readFile(configPath, 'utf8').catch(() => '{}');
  const config = JSON.parse(configData);

  const normalizedCompanyName = companyName.toLowerCase();
  const companyKey = Object.keys(config.companyPaths || {}).find(
    key => key.toLowerCase() === normalizedCompanyName
  );

  const companyConfig = companyKey ? config.companyPaths[companyKey] : null;
  if (!companyConfig || !companyConfig.structure?.structure) {
    throw new Error(`Empresa "${companyName}" no tiene estructura mapeada.`);
  }

  const rootStructure = companyConfig.structure.structure;

  function findDirFlexible(subdirs, target) {
    if (!subdirs) return null;
    const normalizedTarget = target
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    for (const [key, value] of Object.entries(subdirs)) {
      const normalizedKey = key
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (normalizedKey === normalizedTarget) return value;
    }
    return null;
  }

  const gestionSalud = findDirFlexible(rootStructure.subdirectories, "3. Gestión de la Salud");
  if (!gestionSalud) throw new Error("No se encontró '3. Gestión de la Salud'");

  const ausentismoDir = findDirFlexible(gestionSalud.subdirectories, "3.3.6 Medición del ausentismo por causa médica");
  if (!ausentismoDir) throw new Error("No se encontró submódulo de ausentismo");

  // 🆕 Búsqueda inteligente (antes retornaba excelFiles[0] = PRI.xlsx en empresas
  // como ASEL, que tienen PRI.xlsx + A-FR-31 Ausentismo Laboral.xlsx en la misma
  // carpeta). Ahora prioriza el archivo con "AUSENTISMO" o "PI-FO-076" en el
  // nombre; si no, agarra el primer .xlsx que NO sea PRI.
  // 📦985 — Se resuelve desde el disco cuando el config no trae la lista.
  const excelFiles = (await resolverArchivosNodo(ausentismoDir)).filter(f => f.extension?.toLowerCase() === '.xlsx');
  if (excelFiles.length === 0) throw new Error('No hay archivos .xlsx en la carpeta de ausentismo.');

  // 1. Buscar archivo con "AUSENTISMO" o "PI/PG/GI-FO-076" en el nombre
  const ausFile = excelFiles.find(f =>
    /PI-FO-076|PG-FO-076|GI-FO-076|AUSENTISMO/i.test(f.name || '')
  );
  if (ausFile) return ausFile.path;

  // 2. Primer .xlsx que NO sea PRI
  const nonPri = excelFiles.find(f => !/PRI/i.test(f.name || ''));
  if (nonPri) return nonPri.path;

  // 3. Fallback: el primer .xlsx
  return excelFiles[0].path;
}

// Función específica para obtener la ruta del PRI.xlsx
async function obtenerRutaPri(companyName) {
  console.log(`[PRI][RUTA] Obteniendo ruta de PRI.xlsx para empresa: ${companyName}`);
  
  const configData = await fsp.readFile(configPath, 'utf8').catch(() => '{}');
  const config = JSON.parse(configData);

  const normalizedCompanyName = companyName.toLowerCase();
  const companyKey = Object.keys(config.companyPaths || {}).find(
    key => key.toLowerCase() === normalizedCompanyName
  );

  const companyConfig = companyKey ? config.companyPaths[companyKey] : null;
  if (!companyConfig || !companyConfig.structure?.structure) {
    throw new Error(`Empresa "${companyName}" no tiene estructura mapeada.`);
  }

  const rootStructure = companyConfig.structure.structure;

  function findDirFlexible(subdirs, target) {
    if (!subdirs) return null;
    const normalizedTarget = target
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    for (const [key, value] of Object.entries(subdirs)) {
      const normalizedKey = key
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (normalizedKey === normalizedTarget) return value;
    }
    return null;
  }

  const gestionSalud = findDirFlexible(rootStructure.subdirectories, "3. Gestión de la Salud");
  if (!gestionSalud) throw new Error("No se encontró '3. Gestión de la Salud'");

  const ausentismoDir = findDirFlexible(gestionSalud.subdirectories, "3.3.6 Medición del ausentismo por causa médica");
  if (!ausentismoDir) throw new Error("No se encontró submódulo de ausentismo");

  // Buscar específicamente PRI.xlsx
  // 📦985 — Se resuelve desde el disco cuando el config no trae la lista.
  const allFiles = await resolverArchivosNodo(ausentismoDir);
  const priFile = allFiles.find(
    f => f.name && f.name.toUpperCase() === 'PRI.XLSX' && f.extension?.toLowerCase() === '.xlsx'
  );

  if (!priFile) {
    console.log(`[PRI][RUTA] Archivos en la carpeta:`, allFiles.map(f => f.name));
    throw new Error(`No se encontró el archivo PRI.xlsx en la carpeta de ausentismo.`);
  }

  console.log(`[PRI][RUTA] ✅ PRI.xlsx encontrado: ${priFile.path}`);
  return priFile.path;
}

 // =============================================================================
// Handler: Registrar nueva incapacidad en archivo de ausentismo
// =============================================================================
// ✅ Manejador actualizado para procesar y registrar ausentismo
ipcMain.handle('procesar-ausentismo', async (event, empresa, formData) => {
  sendLog(`[MAIN] Registrando nueva incapacidad para empresa: ${empresa}`, 'INFO');

  try {
    // ✅ Obtener la ruta del archivo de ausentismo de manera dinámica
    const filePath = await obtenerRutaAusentismo(empresa);
    sendLog(`[MAIN] Archivo de ausentismo seleccionado: ${filePath}`, 'INFO');

    const { spawn } = require('child_process');
    const scriptPath = getPythonScriptPath('actualizar_ausentismo.py');

    // Verificar que el script existe
    if (!fs.existsSync(scriptPath)) {
      throw new Error(`Script de Python no encontrado: ${scriptPath}`);
    }

    let pythonPath;
    try {
      pythonPath = await getPython();
    } catch (pyError) {
      throw new Error('Python no está instalado. Instale Python 3.10-3.12 desde python.org');
    }

    // ✅ Convertir formData en string seguro para pasar a Python
    const formDataJson = JSON.stringify(formData);

    return new Promise((resolve, reject) => {
      const python = spawn(pythonPath, [
        scriptPath,
        'registrar_incapacidad',
        empresa,      // ARG 1
        filePath,     // ARG 2
        formDataJson  // ARG 3
      ], {
        cwd: path.dirname(scriptPath),
        env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
        windowsHide: true
      });

      let buffer = '';

      // ✅ Captura de salida estándar
      python.stdout.on('data', (data) => {
        buffer += data.toString();
        const lines = buffer.split('\n');
        buffer = lines.pop();
        lines.forEach(line => {
          line = line.trim();
          if (!line) return;

          try {
            const obj = JSON.parse(line);
            if (obj.type === 'log') {
              sendLog(`[Python Registrar] ${obj.message}`, 'INFO');
            } else if (obj.type === 'result') {
              resolve(obj.payload);
            }
          } catch (e) {
            sendLog(`[Python Registrar - RAW] ${line}`, 'DEBUG');
          }
        });
      });

      // ✅ Captura de errores del proceso Python
      python.stderr.on('data', (data) => {
        sendLog(`[Python Registrar - STDERR] ${data.toString()}`, 'ERROR');
      });

      // ✅ Evento al cerrar el proceso
      python.on('close', (code) => {
        if (buffer?.trim()) {
          try {
            const last = JSON.parse(buffer.trim());
            if (last.type === 'result') return resolve(last.payload);
          } catch { /* Ignorar errores menores */ }
        }
        resolve({ success: false, error: 'Proceso cerrado sin resultado.' });
      });

      // ✅ Captura de errores al iniciar Python
      python.on('error', (err) => {
        sendLog(`Error al iniciar Python para registrar incapacidad: ${err.message}`, 'CRITICAL');
        reject(err);
      });
    });

  } catch (error) {
    sendLog(`[ERROR] Falló procesar-ausentismo: ${error.message}`, 'ERROR');
    return { success: false, error: error.message };
  }
});

// Manejador para guardar seguimiento de incapacidades - AHORA USA PRI.xlsx ESPECÍFICAMENTE
ipcMain.handle('save-follow-up', async (event, followUpData, companyName) => {
  console.log('========================================');
  console.log(`[PRI][GUARDAR] Handler save-follow-up llamado para empresa: ${companyName}`);
  sendLog(`[MAIN] Guardando seguimiento de incapacidad para empresa: ${companyName}`, 'INFO');

  try {
    // === OBTENER RUTA ESPECÍFICA DE PRI.xlsx ===
    const filePath = await obtenerRutaPri(companyName);
    console.log(`[PRI][GUARDAR] ✅ PRI.xlsx encontrado: ${filePath}`);
    sendLog(`[MAIN] Archivo PRI.xlsx encontrado: ${filePath}`, 'INFO');

    const { spawn } = require('child_process');
    const scriptPath = getPythonScriptPath('actualizar_ausentismo.py');

    // Verificar que el script existe
    if (!fs.existsSync(scriptPath)) {
      throw new Error(`Script de Python no encontrado: ${scriptPath}`);
    }

    let pythonPath;
    try {
      pythonPath = await getPython();
    } catch (pyError) {
      throw new Error('Python no está instalado. Instale Python 3.10-3.12 desde python.org');
    }

    // Convertir followUpData en string seguro para pasar a Python
    const followUpDataJson = JSON.stringify(followUpData);

    console.log(`[PRI][GUARDAR] Llamando script Python: guardar_seguimiento`);
    console.log(`[PRI][GUARDAR] Empresa: ${companyName}`);
    console.log(`[PRI][GUARDAR] Archivo: ${filePath}`);
    console.log(`[PRI][GUARDAR] Datos:`, followUpData);

    return new Promise((resolve, reject) => {
      const python = spawn(pythonPath, [
        scriptPath,
        'guardar_seguimiento',
        companyName,    // ARG 1
        filePath,       // ARG 2 - Ruta específica de PRI.xlsx
        followUpDataJson // ARG 3
      ], {
        cwd: path.dirname(scriptPath),
        env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
        windowsHide: true
      });

      let buffer = '';

      python.stdout.on('data', (data) => {
        buffer += data.toString();
        const lines = buffer.split('\n');
        buffer = lines.pop();
        lines.forEach(line => {
          line = line.trim();
          if (!line) return;

          try {
            const obj = JSON.parse(line);
            if (obj.type === 'log') {
              sendLog(`[Python Seguimiento] ${obj.message}`, 'INFO');
            } else if (obj.type === 'result') {
              console.log(`[PRI][GUARDAR] Resultado de Python:`, obj.payload);
              resolve(obj.payload);
            }
          } catch (e) {
            sendLog(`[Python Seguimiento - RAW] ${line}`, 'DEBUG');
          }
        });
      });

      python.stderr.on('data', (data) => {
        sendLog(`[Python Seguimiento - STDERR] ${data.toString()}`, 'ERROR');
        console.error(`[PRI][GUARDAR] Error Python:`, data.toString());
      });

      python.on('close', (code) => {
        if (buffer?.trim()) {
          try {
            const last = JSON.parse(buffer.trim());
            if (last.type === 'result') return resolve(last.payload);
          } catch { /* Ignorar errores menores */ }
        }
        resolve({ success: false, error: 'Proceso cerrado sin resultado.' });
      });

      python.on('error', (err) => {
        sendLog(`Error al iniciar Python para guardar seguimiento: ${err.message}`, 'CRITICAL');
        console.error(`[PRI][GUARDAR] Error al iniciar Python:`, err);
        reject(err);
      });
    });

  } catch (error) {
    console.error('[PRI][GUARDAR][ERROR] Error crítico en save-follow-up:', error);
    sendLog(`[ERROR] Falló save-follow-up: ${error.message}`, 'ERROR');
    return { success: false, error: error.message };
  }
});

// Manejador para buscar registros existentes por cédula
ipcMain.handle('buscar-registros-cedula', async (event, cedula, companyName) => {
  console.log('========================================');
  console.log(`[PRI][BUSCAR] Buscando registros para cédula: ${cedula}, empresa: ${companyName}`);

  try {
    const filePath = await obtenerRutaPri(companyName);
    console.log(`[PRI][BUSCAR] ✅ PRI.xlsx encontrado: ${filePath}`);

    const { spawn } = require('child_process');
    const scriptPath = getPythonScriptPath('actualizar_ausentismo.py');

    // Verificar que el script existe
    if (!fs.existsSync(scriptPath)) {
      throw new Error(`Script de Python no encontrado: ${scriptPath}`);
    }

    let pythonPath;
    try {
      pythonPath = await getPython();
    } catch (pyError) {
      throw new Error('Python no está instalado. Instale Python 3.10-3.12 desde python.org');
    }

    return new Promise((resolve, reject) => {
      const python = spawn(pythonPath, [
        scriptPath,
        'buscar_registros_por_cedula',
        companyName,
        filePath,
        cedula
      ], {
        cwd: path.dirname(scriptPath),
        env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
        windowsHide: true
      });

      let buffer = '';

      python.stdout.on('data', (data) => {
        buffer += data.toString();
        const lines = buffer.split('\n');
        buffer = lines.pop();
        lines.forEach(line => {
          line = line.trim();
          if (!line) return;

          try {
            const obj = JSON.parse(line);
            if (obj.type === 'log') {
              sendLog(`[Python Buscar] ${obj.message}`, 'INFO');
            } else if (obj.type === 'result') {
              console.log(`[PRI][BUSCAR] Resultado:`, obj.payload);
              resolve(obj.payload);
            }
          } catch (e) {
            sendLog(`[Python Buscar - RAW] ${line}`, 'DEBUG');
          }
        });
      });

      python.stderr.on('data', (data) => {
        sendLog(`[Python Buscar - STDERR] ${data.toString()}`, 'ERROR');
      });

      python.on('close', (code) => {
        if (buffer?.trim()) {
          try {
            const last = JSON.parse(buffer.trim());
            if (last.type === 'result') return resolve(last.payload);
          } catch { /* ignore */ }
        }
        resolve({ success: false, error: 'Proceso cerrado sin resultado.' });
      });

      python.on('error', (err) => {
        sendLog(`Error al iniciar Python para buscar: ${err.message}`, 'CRITICAL');
        reject(err);
      });
    });

  } catch (error) {
    console.error('[PRI][BUSCAR][ERROR] Error:', error);
    return { success: false, error: error.message };
  }
});

// Manejador para cargar TODOS los registros de PRI.xlsx (para tabla de seguimiento)
ipcMain.handle('buscar-todos-registros-pri', async (event, companyName) => {
  console.log('========================================');
  console.log(`[PRI][TODOS] Cargando todos los registros de PRI para empresa: ${companyName}`);

  try {
    const filePath = await obtenerRutaPri(companyName);
    console.log(`[PRI][TODOS] ✅ PRI.xlsx encontrado: ${filePath}`);

    const { spawn } = require('child_process');
    const scriptPath = getPythonScriptPath('actualizar_ausentismo.py');

    // Verificar que el script existe
    if (!fs.existsSync(scriptPath)) {
      throw new Error(`Script de Python no encontrado: ${scriptPath}`);
    }

    let pythonPath;
    try {
      pythonPath = await getPython();
    } catch (pyError) {
      throw new Error('Python no está instalado. Instale Python 3.10-3.12 desde python.org');
    }

    return new Promise((resolve, reject) => {
      const python = spawn(pythonPath, [
        scriptPath,
        'cargar_todos_registros_pri',
        companyName,
        filePath
      ], {
        cwd: path.dirname(scriptPath),
        env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
        windowsHide: true
      });

      let buffer = '';

      python.stdout.on('data', (data) => {
        buffer += data.toString();
        const lines = buffer.split('\n');
        buffer = lines.pop();
        lines.forEach(line => {
          line = line.trim();
          if (!line) return;

          try {
            const obj = JSON.parse(line);
            if (obj.type === 'log') {
              sendLog(`[Python Todos PRI] ${obj.message}`, 'INFO');
            } else if (obj.type === 'result') {
              console.log(`[PRI][TODOS] Resultado: ${obj.payload.registros?.length || 0} registros`);
              resolve(obj.payload);
            }
          } catch (e) {
            sendLog(`[Python Todos PRI - RAW] ${line}`, 'DEBUG');
          }
        });
      });

      python.stderr.on('data', (data) => {
        sendLog(`[Python Todos PRI - STDERR] ${data.toString()}`, 'ERROR');
      });

      python.on('close', (code) => {
        if (buffer?.trim()) {
          try {
            const last = JSON.parse(buffer.trim());
            if (last.type === 'result') return resolve(last.payload);
          } catch { /* ignore */ }
        }
        resolve({ success: false, error: 'Proceso cerrado sin resultado.' });
      });

      python.on('error', (err) => {
        sendLog(`Error al iniciar Python para cargar todos PRI: ${err.message}`, 'CRITICAL');
        reject(err);
      });
    });

  } catch (error) {
    console.error('[PRI][TODOS][ERROR] Error:', error);
    return { success: false, error: error.message };
  }
});

// Manejador para exportar datos de incapacidades
ipcMain.handle('export-incapacity-data', async (event, companyName) => {
  sendLog(`[MAIN] Exportando datos de incapacidades para empresa: ${companyName}`, 'INFO');

  try {
    // Obtener la ruta del archivo de ausentismo
    const filePath = await obtenerRutaAusentismo(companyName);
    sendLog(`[MAIN] Archivo de origen: ${filePath}`, 'INFO');

    // Crear una ruta para el archivo exportado
    const exportDir = path.join(app.getPath('downloads'), 'Exportados_Incapacidades');
    if (!fs.existsSync(exportDir)) {
      fs.mkdirSync(exportDir, { recursive: true });
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').replace('T', '_').split('_')[0];
    const exportFileName = `incapacidades_${companyName}_${timestamp}.xlsx`;
    const exportPath = path.join(exportDir, exportFileName);

    // Copiar el archivo original al directorio de exportación
    fs.copyFileSync(filePath, exportPath);

    sendLog(`[MAIN] Datos exportados exitosamente a: ${exportPath}`, 'INFO');

    return {
      success: true,
      path: exportPath,
      message: `Datos exportados exitosamente a: ${exportPath}`
    };

  } catch (error) {
    sendLog(`[ERROR] Falló export-incapacity-data: ${error.message}`, 'ERROR');
    return { success: false, error: error.message };
  }
});

// Manejador para obtener historial de seguimientos de una incapacidad
ipcMain.handle('get-follow-up-history', async (event, caseId, companyName) => {
  sendLog(`[MAIN] Obteniendo historial de seguimientos para caso: ${caseId}, empresa: ${companyName}`, 'INFO');

  try {
    // Obtener la ruta del archivo de ausentismo
    const filePath = await obtenerRutaAusentismo(companyName);
    sendLog(`[MAIN] Buscando historial en archivo: ${filePath}`, 'INFO');

    // En este ejemplo simple, creamos datos de historial simulados
    // En una implementación real, esto leería del archivo de datos
    const { spawn } = require('child_process');
    const scriptPath = getPythonScriptPath('actualizar_ausentismo.py');

    // Verificar que el script existe
    if (!fs.existsSync(scriptPath)) {
      throw new Error(`Script de Python no encontrado: ${scriptPath}`);
    }

    let pythonPath;
    try {
      pythonPath = await getPython();
    } catch (pyError) {
      throw new Error('Python no está instalado. Instale Python 3.10-3.12 desde python.org');
    }

    const params = {
      caseId,
      filePath
    };

    return new Promise((resolve, reject) => {
      const python = spawn(pythonPath, [
        scriptPath,
        'obtener_historial',
        companyName,
        caseId,
        filePath
      ], {
        cwd: path.dirname(scriptPath),
        env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
        windowsHide: true
      });

      let buffer = '';

      python.stdout.on('data', (data) => {
        buffer += data.toString();
        const lines = buffer.split('\n');
        buffer = lines.pop();
        lines.forEach(line => {
          line = line.trim();
          if (!line) return;

          try {
            const obj = JSON.parse(line);
            if (obj.type === 'log') {
              sendLog(`[Python Historial] ${obj.message}`, 'INFO');
            } else if (obj.type === 'result') {
              resolve(obj.payload);
            }
          } catch (e) {
            sendLog(`[Python Historial - RAW] ${line}`, 'DEBUG');
          }
        });
      });

      python.stderr.on('data', (data) => {
        sendLog(`[Python Historial - STDERR] ${data.toString()}`, 'ERROR');
      });

      python.on('close', (code) => {
        if (buffer?.trim()) {
          try {
            const last = JSON.parse(buffer.trim());
            if (last.type === 'result') return resolve(last.payload);
          } catch { /* Ignorar errores menores */ }
        }
        // Si no hay resultado del proceso Python, devolver un historial vacío
        resolve({
          success: true,
          followUps: []
        });
      });

      python.on('error', (err) => {
        sendLog(`Error al iniciar Python para obtener historial: ${err.message}`, 'CRITICAL');
        reject(err);
      });
    });

  } catch (error) {
    sendLog(`[ERROR] Falló get-follow-up-history: ${error.message}`, 'ERROR');
    return { success: false, error: error.message, followUps: [] };
  }
});

// Manejador para cargar datos de seguimientos desde el archivo externo

ipcMain.handle('load-follow-up-data', async (event, companyName) => {

  sendLog(`[MAIN][DEBUG] El handler 'load-follow-up-data' ha sido invocado para la empresa: ${companyName}.`);

  sendLog(`[MAIN] Cargando datos de seguimientos para empresa: ${companyName}`, 'INFO');



  try {

    // Ruta al archivo de seguimientos

    const seguimientoFilePath = path.join(app.getPath('documents'), 'Seguimiento Casos Medicos.xlsx');

    sendLog(`[MAIN] Archivo de seguimientos buscado en: ${seguimientoFilePath}`, 'INFO');



    // Verificar si existe en la ruta predeterminada, si no, probar ruta en Google Drive

    let filePathToUse = seguimientoFilePath;

    if (!fs.existsSync(seguimientoFilePath)) {

      const googleDrivePath = "G:\\Mi unidad\\2. Trabajo\\1. SG-SST\\2. Temporales Comfa\\Seguimiento Casos Medicos.xlsx";

      if (fs.existsSync(googleDrivePath)) {

        filePathToUse = googleDrivePath;

        sendLog(`[MAIN] Usando ruta de Google Drive: ${filePathToUse}`, 'INFO');

      } else {

        sendLog(`[MAIN] Archivo de seguimientos no encontrado en ninguna ubicación`, 'WARN');

        return { success: true, followUps: {}, message: 'Archivo de seguimientos no encontrado' };

      }

    }



    // Usar pandas para leer el archivo de seguimientos

    const { spawn } = require('child_process');

    const scriptPath = getPythonScriptPath('actualizar_ausentismo.py');

    // Verificar que el script existe
    if (!fs.existsSync(scriptPath)) {
      throw new Error(`Script de Python no encontrado: ${scriptPath}`);
    }

    let pythonPath;
    try {
      pythonPath = await getPython();
    } catch (pyError) {
      throw new Error('Python no está instalado. Instale Python 3.10-3.12 desde python.org');
    }

    return new Promise((resolve, reject) => {

      const python = spawn(pythonPath, [

        scriptPath,

        'cargar_seguimientos',

        companyName,

        filePathToUse

      ], {

        cwd: path.dirname(scriptPath),

        env: { ...process.env, PYTHONIOENCODING: 'utf-8' },

        windowsHide: true

      });



      let buffer = '';



      python.stdout.on('data', (data) => {

        buffer += data.toString();

        const lines = buffer.split('\n');

        buffer = lines.pop();

        lines.forEach(line => {

          line = line.trim();

          if (!line) return;



          try {

            const obj = JSON.parse(line);

            if (obj.type === 'log') {

              sendLog(`[Python Carga Seguimientos] ${obj.message}`, 'INFO');

            } else if (obj.type === 'result') {

              resolve(obj.payload);

            }

          } catch (e) {

            sendLog(`[Python Carga Seguimientos - RAW] ${line}`, 'DEBUG');

          }

        });

      });



      python.stderr.on('data', (data) => {

        sendLog(`[Python Carga Seguimientos - STDERR] ${data.toString()}`, 'ERROR');

      });



      python.on('close', (code) => {

        if (buffer?.trim()) {

          try {

            const last = JSON.parse(buffer.trim());

            if (last.type === 'result') return resolve(last.payload);

          } catch { /* Ignorar errores menores */ }

        }

        // Si no hay resultado del proceso Python, devolver un objeto vacío

        resolve({

          success: true,

          followUps: {}

        });

      });



      python.on('error', (err) => {

        sendLog(`Error al iniciar Python para cargar seguimientos: ${err.message}`, 'CRITICAL');

        reject(err);

      });

    });



  } catch (error) {

    sendLog(`[ERROR] Falló load-follow-up-data: ${error.message}`, 'ERROR');

    return { success: false, error: error.message, followUps: {} };

  }

});



// --- Manejador para guardar HTML de depuración ---

ipcMain.handle('save-debug-html', async (event, htmlContent) => {

  try {

    const tempDir = app.getPath('temp');

    const filePath = path.join(tempDir, 'debug_pdf_content.html');

    await fsp.writeFile(filePath, htmlContent, 'utf8');

    sendLog(`[DEBUG] HTML de depuración guardado en: ${filePath}`, 'INFO');

    return { success: true, path: filePath };

  } catch (error) {

    sendLog(`[ERROR] No se pudo guardar el HTML de depuración: ${error.message}`, 'ERROR');

    return { success: false, error: error.message };

  }

});



// --- Manejador para generar acta de COPASST ---
ipcMain.handle('generate-copasst-acta', async (event, changes, savePath = null) => {
  sendLog(`[MAIN][generate-copasst-acta] Handler invocado con ${changes.length} cambios`, 'INFO');

  try {
    // Validar que los cambios se hayan enviado correctamente
    if (!Array.isArray(changes)) {
      throw new Error('El parámetro "changes" debe ser un array de cambios para aplicar al Excel.');
    }

    // Obtener la ruta de Python
    let pythonPath;
    try {
      pythonPath = await getPython();
    } catch (pyError) {
      throw new Error('Python no está instalado. Instale Python 3.10-3.12 desde python.org');
    }
    sendLog(`[MAIN][generate-copasst-acta] Usando Python de: ${pythonPath}`, 'DEBUG');

    // Definir rutas necesarias
    const scriptPath = getPythonScriptPath('copasst_acta_generator.py');

    // Verificar que el script existe
    if (!fs.existsSync(scriptPath)) {
      throw new Error(`Script de Python no encontrado: ${scriptPath}`);
    }

    const tempDir = app.getPath('temp'); // Directorio temporal del sistema
    const tempJsonPath = path.join(tempDir, `temp_acta_data_${Date.now()}.json`);

    // Determinar la ruta de salida basada en si se proporcionó savePath
    let outputPath;
    if (savePath) {
      outputPath = savePath;
    } else {
      const outputDir = path.join(app.getPath('documents'), 'SG-SST', 'Actas_COPASST');
      // Asegurar que el directorio de salida exista
      if (!fs.existsSync(outputDir)) {
        await fsp.mkdir(outputDir, { recursive: true });
        sendLog(`[MAIN][generate-copasst-acta] Directorio de salida creado: ${outputDir}`, 'INFO');
      }

      // Definir nombre de archivo con timestamp
      const MESES_FB = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
      const fileName = `ACT-FO-029 Acta de Reunión Copasst ${MESES_FB[new Date().getMonth()]}.xlsx`;
      outputPath = path.join(outputDir, fileName);
    }

    // Guardar los datos temporales en un archivo JSON
    const tempData = {
      changes: changes,
      timestamp: new Date().toISOString()
    };

    await fsp.writeFile(tempJsonPath, JSON.stringify(tempData, null, 2), 'utf8');
    sendLog(`[MAIN][generate-copasst-acta] Datos temporales guardados en: ${tempJsonPath}`, 'DEBUG');

    // Ejecutar el script Python
    const { stdout, stderr } = await execFilePromise(pythonPath, [scriptPath, tempJsonPath, outputPath]);

    // Verificar el resultado del script
    if (stderr) {
      sendLog(`[MAIN][generate-copasst-acta] Python stderr: ${stderr}`, 'WARN');
    }

    sendLog(`[MAIN][generate-copasst-acta] stdout del script Python: ${stdout}`, 'DEBUG');

    // Verificar que el archivo de salida haya sido creado
    if (!fs.existsSync(outputPath)) {
      throw new Error(`El archivo de salida no se creó correctamente en: ${outputPath}`);
    }

            sendLog(`[MAIN][generate-copasst-acta] Acta generada exitosamente en: ${outputPath}`, 'INFO');

            // Invalidar cache de recursos para que se recalculen estadisticas de actas
            try {
                const savedConfigPath = path.join(app.getPath('userData'), 'config.json');
                const savedConfig = JSON.parse(fs.readFileSync(savedConfigPath, 'utf8') || '{}');
                const normalizedOutput = outputPath.toLowerCase().replace(/\\/g, '/');
                for (const [cName, cData] of Object.entries(savedConfig.companyPaths || {})) {
                    const companyRoot = (cData.root || cData.ruta_base || '').toLowerCase().replace(/\\/g, '/');
                    if (companyRoot && normalizedOutput.includes(companyRoot)) {
                        const cacheKey = `recursos_${cName.toUpperCase()}`;
                        statsMemoryCache.delete(cacheKey);
                        sendLog(`[CACHE] Invalidado: ${cacheKey} tras generar acta COPASST`, 'INFO');
                        break;
                    }
                }
            } catch (cacheErr) {
                sendLog(`[CACHE] Error invalidando cache tras acta COPASST: ${cacheErr.message}`, 'WARN');
            }

            // Limpiar el archivo temporal
    try {
      await fsp.unlink(tempJsonPath);
      sendLog(`[MAIN][generate-copasst-acta] Archivo temporal eliminado: ${tempJsonPath}`, 'INFO');
    } catch (cleanupError) {
      sendLog(`[MAIN][generate-copasst-acta] Error al eliminar archivo temporal: ${cleanupError.message}`, 'WARN');
    }

    return {
      success: true,
      documentPath: outputPath,
      message: 'Acta de COPASST generada exitosamente'
    };

  } catch (error) {
    sendLog(`[MAIN][generate-copasst-acta] Error: ${error.message}`, 'ERROR');
    return {
      success: false,
      error: error.message
    };
  }
});

// --- Manejador para generar acta de Comité de Convivencia ---
ipcMain.handle('generate-convivencia-acta', async (event, changes, savePath = null) => {
  sendLog(`[MAIN][generate-convivencia-acta] Handler invocado con ${changes.length} cambios`, 'INFO');

  try {
    // Validar que los cambios se hayan enviado correctamente
    if (!Array.isArray(changes)) {
      throw new Error('El parámetro "changes" debe ser un array de cambios para aplicar al Excel.');
    }

    // Obtener la ruta de Python
    let pythonPath;
    try {
      pythonPath = await getPython();
    } catch (pyError) {
      throw new Error('Python no está instalado. Instale Python 3.10-3.12 desde python.org');
    }
    sendLog(`[MAIN][generate-convivencia-acta] Usando Python de: ${pythonPath}`, 'DEBUG');

    // Definir rutas necesarias
    const scriptPath = getPythonScriptPath('comite_convivencia_acta_generator.py');

    // Verificar que el script existe
    if (!fs.existsSync(scriptPath)) {
      throw new Error(`Script de Python no encontrado: ${scriptPath}`);
    }

    const tempDir = app.getPath('temp'); // Directorio temporal del sistema
    const tempJsonPath = path.join(tempDir, `temp_convivencia_acta_changes_${Date.now()}.json`);

    // Determinar la ruta de salida basada en si se proporcionó savePath
    let outputPath;
    if (savePath) {
      outputPath = savePath;
    } else {
      const outputDir = path.join(app.getPath('documents'), 'SG-SST', 'Actas_Convivencia');
      // Asegurar que el directorio de salida exista
      if (!fs.existsSync(outputDir)) {
        await fsp.mkdir(outputDir, { recursive: true });
        sendLog(`[MAIN][generate-convivencia-acta] Directorio de salida creado: ${outputDir}`, 'INFO');
      }

      // Definir nombre de archivo con timestamp
      const fileName = `ACTA_CONVIVENCIA_${new Date().toISOString().slice(0, 10)}_${Date.now()}.xlsx`;
      outputPath = path.join(outputDir, fileName);
    }

    // Guardar los datos temporales en un archivo JSON
    const tempData = {
      changes: changes,
      timestamp: new Date().toISOString()
    };

    await fsp.writeFile(tempJsonPath, JSON.stringify(tempData, null, 2), 'utf8');
    sendLog(`[MAIN][generate-convivencia-acta] Datos temporales guardados en: ${tempJsonPath}`, 'DEBUG');

    // Ejecutar el script Python
    const { stdout, stderr } = await execFilePromise(pythonPath, [scriptPath, tempJsonPath, outputPath]);

    // Verificar el resultado del script
    if (stderr) {
      sendLog(`[MAIN][generate-convivencia-acta] Python stderr: ${stderr}`, 'WARN');
    }

    sendLog(`[MAIN][generate-convivencia-acta] stdout del script Python: ${stdout}`, 'DEBUG');

    // Verificar que el archivo de salida haya sido creado
    if (!fs.existsSync(outputPath)) {
      throw new Error(`El archivo de salida no se creó correctamente en: ${outputPath}`);
    }

            sendLog(`[MAIN][generate-convivencia-acta] Acta generada exitosamente en: ${outputPath}`, 'INFO');

            // Invalidar cache de recursos para que se recalculen estadisticas de actas
            try {
                const savedConfigPath = path.join(app.getPath('userData'), 'config.json');
                const savedConfig = JSON.parse(fs.readFileSync(savedConfigPath, 'utf8') || '{}');
                const normalizedOutput = outputPath.toLowerCase().replace(/\\/g, '/');
                for (const [cName, cData] of Object.entries(savedConfig.companyPaths || {})) {
                    const companyRoot = (cData.root || cData.ruta_base || '').toLowerCase().replace(/\\/g, '/');
                    if (companyRoot && normalizedOutput.includes(companyRoot)) {
                        const cacheKey = `recursos_${cName.toUpperCase()}`;
                        statsMemoryCache.delete(cacheKey);
                        sendLog(`[CACHE] Invalidado: ${cacheKey} tras generar acta Convivencia`, 'INFO');
                        break;
                    }
                }
            } catch (cacheErr) {
                sendLog(`[CACHE] Error invalidando cache tras acta Convivencia: ${cacheErr.message}`, 'WARN');
            }

            // Limpiar el archivo temporal
    try {
      await fsp.unlink(tempJsonPath);
      sendLog(`[MAIN][generate-convivencia-acta] Archivo temporal eliminado: ${tempJsonPath}`, 'INFO');
    } catch (cleanupError) {
      sendLog(`[MAIN][generate-convivencia-acta] Error al eliminar archivo temporal: ${cleanupError.message}`, 'WARN');
    }

    return {
      success: true,
      documentPath: outputPath,
      message: 'Acta de Comité de Convivencia generada exitosamente'
    };

  } catch (error) {
    sendLog(`[MAIN][generate-convivencia-acta] Error: ${error.message}`, 'ERROR');
    return {
      success: false,
      error: error.message
    };
  }
});

// ==========================================================================
// Handler: Autollenado inteligente de Acta COPASST
// Recopila datos de múltiples módulos para pre-llenar el formulario del acta
// ==========================================================================
ipcMain.handle('get-copasst-auto-fill-data', async (event, companyName) => {
  sendLog(`[K+AIRSST][COPASST][AUTO_FILL][START] Empresa: ${companyName}`, 'INFO');

  const MESES_CAPITALIZED = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
  ];
  const MESES_LOWER = MESES_CAPITALIZED.map(m => m.toLowerCase());
  const currentYear = new Date().getFullYear();

  const emptyResult = {
    success: true,
    data: {
      nextActaNumber: 1,
      lastActaNumber: 0,
      lastActaMonth: null,
      lastActaMonthNumber: 0,
      lastActaYear: currentYear,
      targetMonth: MESES_CAPITALIZED[new Date().getMonth()],
      targetMonthNumber: new Date().getMonth() + 1,
      targetYear: currentYear,
      suggestedDate: new Date().toISOString().split('T')[0],
      agenda: [],
      desarrollo: [],
      warnings: []
    }
  };

  try {
    const basePath = await getCompanyRootPath(companyName);
    if (!basePath) {
      emptyResult.data.warnings.push('Empresa no configurada');
      return emptyResult;
    }

    const copasstPath = path.join(basePath, '1. Recursos');
    let copasstDir = null;
    try {
      const entries = await fsp.readdir(copasstPath);
      copasstDir = entries.find(e => e.includes('1.1.6') && e.toLowerCase().includes('copasst'));
    } catch (err) {
      emptyResult.data.warnings.push('Carpeta COPASST no encontrada');
      return emptyResult;
    }

    if (!copasstDir) {
      emptyResult.data.warnings.push('Submódulo 1.1.6 no encontrado');
      return emptyResult;
    }

    const copasstFullPath = path.join(copasstPath, copasstDir);
    sendLog(`[K+AIRSST][COPASST][AUTO_FILL] Ruta COPASST: ${copasstFullPath}`, 'DEBUG');

    // ============================================================
    // PASO 1: Encontrar última acta y leer consecutivo
    // ============================================================
    let lastActaNumber = 0;
    let lastActaMonth = null;
    let lastActaMonthNumber = 0;
    let lastActaYear = currentYear;

    const yearFoldersToScan = [currentYear, currentYear - 1];
    let allActas = [];

    for (const year of yearFoldersToScan) {
      const yearFolderPath = path.join(copasstFullPath, `COPASST ${year}`);
      if (!fs.existsSync(yearFolderPath)) continue;

      const actasInYear = getActasByFileName(yearFolderPath);
      for (const acta of actasInYear) {
        allActas.push({ ...acta, year });
      }
    }

    allActas.sort((a, b) => {
      if (a.year !== b.year) return b.year - a.year;
      return b.monthNumber - a.monthNumber;
    });

    let lastActaFilePath = null;

    if (allActas.length > 0) {
      const latestActa = allActas[0];
      lastActaMonth = latestActa.month;
      lastActaMonthNumber = latestActa.monthNumber;
      lastActaYear = latestActa.year;
      lastActaFilePath = path.join(copasstFullPath, `COPASST ${latestActa.year}`, latestActa.fileName);

      if (fs.existsSync(lastActaFilePath) && lastActaFilePath.toLowerCase().endsWith('.xlsx')) {
        try {
          const ExcelJS = require('exceljs');
          const workbook = new ExcelJS.Workbook();
          const fileBuffer = await fsp.readFile(lastActaFilePath);
          await workbook.xlsx.load(fileBuffer);
          const worksheet = workbook.worksheets[0];

          if (worksheet) {
            const actaNumCell = worksheet.getCell(5, 7); // F5 en Excel = row 5, col 7
            const cellValue = actaNumCell.value;
            if (cellValue !== null && cellValue !== undefined) {
              const parsed = parseInt(String(cellValue).trim());
              if (!isNaN(parsed) && parsed > 0) {
                lastActaNumber = parsed;
                sendLog(`[K+AIRSST][COPASST][AUTO_FILL] Consecutivo leído: ${lastActaNumber} de ${latestActa.fileName}`, 'INFO');
              }
            }
          }
        } catch (excelErr) {
          sendLog(`[K+AIRSST][COPASST][AUTO_FILL] Error leyendo Excel: ${excelErr.message}`, 'WARN');
          emptyResult.data.warnings.push('No se pudo leer consecutivo del Excel anterior');
        }
      }
    }

    // ============================================================
    // PASO 2: Calcular mes objetivo y fecha sugerida
    // ============================================================
    let targetMonthNumber, targetYear;

    if (lastActaMonthNumber > 0 && lastActaYear > 0) {
      targetMonthNumber = lastActaMonthNumber + 1;
      targetYear = lastActaYear;
      if (targetMonthNumber > 12) {
        targetMonthNumber = 1;
        targetYear = targetYear + 1;
      }
    } else {
      targetMonthNumber = new Date().getMonth() + 1;
      targetYear = currentYear;
    }

    const targetMonth = numberToMonth(targetMonthNumber);

    function getFirstBusinessDay(year, month) {
      for (let day = 1; day <= 5; day++) {
        const date = new Date(year, month - 1, day);
        const dayOfWeek = date.getDay();
        if (dayOfWeek !== 0 && dayOfWeek !== 6) {
          return date.toISOString().split('T')[0];
        }
      }
      return new Date(year, month - 1, 6).toISOString().split('T')[0];
    }

    const suggestedDate = getFirstBusinessDay(targetYear, targetMonthNumber);

    function getLastDayOfMonth(year, month) {
      const date = new Date(year, month, 0);
      return date.toISOString().split('T')[0];
    }

    const lastDayOfTargetMonth = getLastDayOfMonth(targetYear, targetMonthNumber);

    // ============================================================
    // PASO 3: Construir agenda (3 items fijos)
    // ============================================================
    const nextActaNumber = lastActaNumber + 1;

    const previousMonthNumber = targetMonthNumber - 1;
    let previousMonthYear = targetYear;
    let previousMonthName;
    if (previousMonthNumber < 1) {
      previousMonthName = numberToMonth(12);
      previousMonthYear = targetYear - 1;
    } else {
      previousMonthName = numberToMonth(previousMonthNumber);
    }

    const agenda = [
      {
        tema: `Revisión del acta anterior N° ${lastActaNumber}`,
        duracion: '00:10 Minutos',
        lider: 'Representante del Copasst'
      },
      {
        tema: `Revisión de Accidentes del Mes de ${previousMonthName}`,
        duracion: '00:10 Minutos',
        lider: 'Representante del Copasst'
      },
      {
        tema: `Revisión Avance de Cumplimiento del Plan de Trabajo Anual mes de ${previousMonthName} ${previousMonthYear}`,
        duracion: '00:30 Minutos',
        lider: 'Representante del Copasst'
      }
    ];

    // ============================================================
    // PASO 4: Barrer Plan de Trabajo para desarrollo item 1
    // ============================================================
    const desarrollo = [];
    let planActivitiesExecuted = [];

    try {
      const posiblesNombresGI = [
        '2. Gestión Integral', '2. Gestion Integral', '2. Gestión Integral del SG-SST'
      ];
      let gestionIntegralPath = null;
      for (const nombre of posiblesNombresGI) {
        const pathIntento = path.join(basePath, nombre);
        if (fs.existsSync(pathIntento)) {
          gestionIntegralPath = pathIntento;
          break;
        }
      }

      if (gestionIntegralPath) {
        const posiblesNombresPlan = [
          '2.4.1 Plan de Trabajo Anual', '2.4 Plan de Trabajo Anual',
          '2.4.1 Plan de Trabajo', '2.4 Plan de Trabajo', 'Plan de Trabajo Anual'
        ];
        let planFolderPath = null;
        for (const nombre of posiblesNombresPlan) {
          const pathIntento = path.join(gestionIntegralPath, nombre);
          if (fs.existsSync(pathIntento)) {
            planFolderPath = pathIntento;
            break;
          }
        }

if (planFolderPath) {
      const planYearForPrevious = previousMonthYear;
      const planFiles = await fsp.readdir(planFolderPath);
      // 📦1166 · Se elige la COPIA .xlsx si existe: es la que tiene los cambios.
      let planFile = elegirArchivoPlan(planFiles, planYearForPrevious);
      if (!planFile && planYearForPrevious !== targetYear) {
        planFile = elegirArchivoPlan(planFiles, targetYear);
      }

      if (planFile) {
        const planFilePath = path.join(planFolderPath, planFile);
        const workbook = xlsx.readFile(planFilePath);

        let worksheet = null;
        let targetSheetName = '';
        const priorityNames = ['PLAN DE TRABAJO', 'CRONOGRAMA', 'MATRIZ', 'ACTIVIDADES', 'PLAN ANUAL'];
        for (const sheetName of workbook.SheetNames) {
          const normalizedName = sheetName.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
          if (priorityNames.some(p => normalizedName.includes(p))) {
            if (normalizedName.includes(planYearForPrevious.toString())) {
              targetSheetName = sheetName;
              break;
            }
            if (normalizedName.includes(targetYear.toString())) {
              targetSheetName = sheetName;
              break;
            }
            if (!targetSheetName) targetSheetName = sheetName;
          }
        }
        if (!targetSheetName) targetSheetName = workbook.SheetNames[0];
            worksheet = workbook.Sheets[targetSheetName];

            const rawData = xlsx.utils.sheet_to_json(worksheet, { header: 1, defval: '' });

            let headerRowIndex = -1;
            let columnMap = {};
            const normalize = (str) => {
              if (!str) return '';
              return str.toString().toLowerCase().trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            };

            for (let i = 0; i < Math.min(15, rawData.length); i++) {
              const row = rawData[i];
              if (!Array.isArray(row)) continue;
              let monthCount = 0;
              let hasActividades = false;
              row.forEach(cell => {
                const val = normalize(cell);
                if (['ene', 'feb', 'mar', 'abr', 'may', 'jun'].every(m => val.includes(m))) monthCount = 6;
                if (val.includes('actividad')) hasActividades = true;
              });
              if (monthCount >= 6 && hasActividades) {
                headerRowIndex = i;
                row.forEach((cell, colIndex) => {
                  const val = normalize(cell);
                  if (val.includes('actividad')) columnMap['actividad'] = colIndex;
                  else if (val.includes('responsable')) columnMap['responsable'] = colIndex;
                  else {
                    for (let m = 0; m < 12; m++) {
                      const monthAbbr = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
                      const monthFull = MESES_LOWER;
                      if (val === monthAbbr[m] || val === monthFull[m]) {
                        columnMap[MESES_LOWER[m]] = colIndex;
                        break;
                      }
                    }
                  }
                });
                break;
              }
            }

            if (headerRowIndex === -1) {
              columnMap = {
                'actividad': 1, 'responsable': 2,
                'enero': 3, 'febrero': 4, 'marzo': 5, 'abril': 6,
                'mayo': 7, 'junio': 8, 'julio': 9, 'agosto': 10,
                'septiembre': 11, 'octubre': 12, 'noviembre': 13, 'diciembre': 14
              };
              headerRowIndex = 7;
            }

const previousMonthIdx = previousMonthNumber < 1 ? 11 : previousMonthNumber - 1;
const previousMonthKey = MESES_LOWER[previousMonthIdx];
const targetCol = columnMap[previousMonthKey];
            const actividadCol = columnMap['actividad'] || 1;
            const responsableCol = columnMap['responsable'] || 2;
            const nivel1Keywords = ['MEDICINA PREVENTIVA', 'SEGURIDAD INDUSTRIAL', 'HIGIENE INDUSTRIAL', 'SALUD PUBLICA', 'BIENESTAR', 'VERIFICACION', 'INTEGRAL'];
            const nivel3Keywords = ['PLANEAR', 'HACER', 'VERIFICAR', 'ACTUAR', 'PHVA'];

            if (targetCol !== undefined) {
              for (let i = headerRowIndex + 1; i < rawData.length; i++) {
                const row = rawData[i];
                if (!row) continue;
                const actividad = String(row[actividadCol] || '').trim();
                if (!actividad || actividad.length < 2) continue;
                if (actividad.toLowerCase().includes('total') || actividad.toLowerCase().includes('velocímetro')) continue;

                const colA = String(row[0] || '').trim().toUpperCase();
                let isLevel4 = false;

                if (colA !== '' && !isNaN(parseFloat(colA.replace(',', '.')))) {
                  isLevel4 = true;
                } else if (colA === 'T1' || colA === 'T2' || colA === 'T3') {
                  isLevel4 = false;
                } else {
                  const normalizedAct = actividad.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
                  if (nivel1Keywords.some(k => normalizedAct.includes(k))) isLevel4 = false;
                  else if (nivel3Keywords.some(k => normalizedAct === k || normalizedAct.startsWith(k))) isLevel4 = false;
                  else isLevel4 = true;
                }

                if (!isLevel4) continue;

                const mesValor = String(row[targetCol] || '').trim().toUpperCase();
                if (mesValor === 'C' || mesValor === 'P') {
                  planActivitiesExecuted.push({
                    name: actividad,
                    status: mesValor === 'C' ? 'Completada' : 'Programada',
                    responsible: String(row[responsableCol] || '').trim()
                  });
                }
              }
            }

            sendLog(`[K+AIRSST][COPASST][AUTO_FILL] Plan de Trabajo: ${planActivitiesExecuted.length} actividades para ${previousMonthName} (mes anterior al acta)`, 'INFO');
          }
        }
      }
    } catch (planErr) {
      sendLog(`[K+AIRSST][COPASST][AUTO_FILL] Error barrido Plan Trabajo: ${planErr.message}`, 'WARN');
      emptyResult.data.warnings.push('No se pudo leer Plan de Trabajo');
    }

// Desarrollo item 1: Revisión del Acta Anterior
desarrollo.push({
tema: 'Revisión del Acta Anterior, se continúan realizando las inspecciones programadas y están acorde, se continua desarrollando las actividades contempladas en el plan de trabajo anual.',
compromisos: 'Ninguno',
fecha: lastDayOfTargetMonth,
responsable: 'Miembros del Copasst'
});

    // ============================================================
    // PASO 5: Barrer accidentalidad para desarrollo item 2
    // ============================================================
    let accidentData = null;

    try {
      const prevMonthIndex = targetMonthNumber - 2;
      const prevMonthYearForAccidents = targetMonthNumber === 1 ? targetYear - 1 : targetYear;

      const gestionSaludDir = path.join(basePath, '3. Gestión de la Salud');

      try {
        const gestionEntries = await fsp.readdir(gestionSaludDir);
        const registro323Folder = gestionEntries.find(f => f.startsWith('3.2.3'));
        if (registro323Folder) {
          const submoduleDir = path.join(gestionSaludDir, registro323Folder);
          const entries = await fsp.readdir(submoduleDir);
          const excelFile = entries.find(f => f.toLowerCase().endsWith('.xlsx') && !f.startsWith('~$'));
          if (excelFile) {
            const filePath = path.join(submoduleDir, excelFile);
            const workbook = xlsx.readFile(filePath);
            const sheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[sheetName];
            const rawData = xlsx.utils.sheet_to_json(worksheet, { header: 1, defval: '' });

            let headerRowIdx = -1;
            for (let i = 0; i < Math.min(10, rawData.length); i++) {
              const row = rawData[i];
              if (row && row.some(c => {
                const s = String(c).trim().toLowerCase();
                return s === 'ciudad' || s === 'año' || s === 'evento';
              })) {
                headerRowIdx = i;
                break;
              }
            }
            if (headerRowIdx === -1) headerRowIdx = 0;

            const headers = rawData[headerRowIdx].map(h => String(h).trim().replace(/\r\n|\r|\n/g, ''));
const idx = (name) => headers.findIndex(h => h.toLowerCase() === name.toLowerCase());
const iAnio = idx('Año');
const iFecha = idx('Fecha del incidente');
const iMes = idx('Mes');
const iEvento = idx('Evento');
const iNombreCompleto = idx('Nombre Completo');
const iNombre = idx('Nombre') !== -1 ? idx('Nombre') : idx('Trabajador');
const iIdentificacion = idx('Identificación') !== -1 ? idx('Identificación') : idx('Cédula');

            const MESES_MAP = {
              'enero':0,'febrero':1,'marzo':2,'abril':3,'mayo':4,'junio':5,
              'julio':6,'agosto':7,'septiembre':8,'octubre':9,'noviembre':10,'diciembre':11,
              'ene':0,'feb':1,'mar':2,'abr':3,'may':4,'jun':5,
              'jul':6,'ago':7,'sep':8,'oct':9,'nov':10,'dic':11
            };

            const accidentsInPrevMonth = [];
            const prevMonth0Index = prevMonthIndex >= 0 ? prevMonthIndex : 11;
            const yearToMatch = prevMonthYearForAccidents;

            for (let r = headerRowIdx + 1; r < rawData.length; r++) {
              const row = rawData[r];
              if (!row) continue;

              const anio = parseInt(row[iAnio]);
              if (!anio || anio !== yearToMatch) continue;

              const evento = String(row[iEvento] || '').trim().toLowerCase();
              if (evento !== 'at') continue;

let mesIdx = -1;
let fechaParsed = null;
const fechaVal = row[iFecha];
if (fechaVal) {
  let fecha = null;
  if (typeof fechaVal === 'number') {
    const d = xlsx.SSF.parse_date_code(fechaVal);
    fecha = new Date(d.y, d.m - 1, d.d);
    fechaParsed = `${String(d.d).padStart(2,'0')}/${String(d.m).padStart(2,'0')}/${d.y}`;
  } else {
    fecha = new Date(fechaVal);
    if (!isNaN(fecha.getTime())) {
      const dd = String(fecha.getDate()).padStart(2,'0');
      const mm = String(fecha.getMonth() + 1).padStart(2,'0');
      const yyyy = fecha.getFullYear();
      fechaParsed = `${dd}/${mm}/${yyyy}`;
    }
  }
  if (fecha && !isNaN(fecha.getTime())) mesIdx = fecha.getMonth();
}

              if (mesIdx === -1 && iMes >= 0) {
                const mesLabel = String(row[iMes] || '').trim().toLowerCase();
                mesIdx = MESES_MAP[mesLabel];
              }

if (mesIdx === prevMonth0Index) {
  const nombre = iNombreCompleto >= 0 ? String(row[iNombreCompleto] || '').trim() : (iNombre >= 0 ? String(row[iNombre] || '').trim() : 'Trabajador');
  const identificacion = iIdentificacion >= 0 ? String(row[iIdentificacion] || '').trim() : '';
  accidentsInPrevMonth.push({ nombre, identificacion, fechaEvento: fechaParsed || '' });
}
            }

            accidentData = { count: accidentsInPrevMonth.length, persons: accidentsInPrevMonth };
            sendLog(`[K+AIRSST][COPASST][AUTO_FILL] Accidentes en ${previousMonthName}: ${accidentsInPrevMonth.length}`, 'INFO');
          }
        }
      } catch (accErr) {
        sendLog(`[K+AIRSST][COPASST][AUTO_FILL] Error lectura accidentalidad: ${accErr.message}`, 'WARN');
      }

      // Verificar investigaciones para accidentes encontrados
      let hasInvestigation = false;
      if (accidentData && accidentData.count > 0) {
        try {
          const invSubmodulePath = await _findInvestigacionSubmodulePath(companyName);
          const furatSubmodulePath = await _findReportesAccidentesSubmodulePath(companyName);

          if (invSubmodulePath && fs.existsSync(invSubmodulePath)) {
            const invDiscovered = await _discoverInvestigations(invSubmodulePath);

            for (const accident of accidentData.persons) {
              const matchedInv = invDiscovered.find(inv =>
                _isSamePerson(accident.nombre, inv.name) &&
                _extractYearFromPath(inv.relativePath) === prevMonthYearForAccidents
              );

              if (matchedInv) {
                let invEstado = 'pendiente';
                if (matchedInv.isFolder) {
                  try {
                    const folderFiles = await fsp.readdir(matchedInv.fullPath, { withFileTypes: true });
                    const fileInfos = folderFiles.filter(f => f.isFile()).map(f => ({ name: f.name }));
                    const state = _analyzeInvestigationState(matchedInv.name, fileInfos);
                    invEstado = state.estado;
                  } catch (e) { /* mantener pendiente */ }
                }
                accident.hasInvestigation = invEstado === 'completada';
                accident.investigationStatus = invEstado;
                if (invEstado === 'completada') hasInvestigation = true;
              } else {
                accident.hasInvestigation = false;
                accident.investigationStatus = 'sin_investigacion';
              }
            }
          }
        } catch (invErr) {
          sendLog(`[K+AIRSST][COPASST][AUTO_FILL] Error verificación investigaciones: ${invErr.message}`, 'WARN');
        }

// Desarrollo item 2: Accidentalidad del mes anterior
const personsWithoutInvestigation = accidentData.persons.filter(p => !p.hasInvestigation);
const accidentLines = [];
accidentLines.push(`En el mes de ${previousMonthName} ${prevMonthYearForAccidents}, Se presentó(ron) ${accidentData.count} accidente(s) de trabajo:`);
accidentData.persons.forEach((p, i) => {
  const parts = [p.nombre];
  if (p.identificacion) parts.push(p.identificacion);
  if (p.fechaEvento) parts.push(p.fechaEvento);
  accidentLines.push(`  ${i + 1}. ${parts.join(' — ')}`);
});
let accidentTema = accidentLines.join('\n');
const compromisoAccidente = personsWithoutInvestigation.length > 0
? 'Pendiente investigación'
: 'Ninguno';

desarrollo.push({
tema: accidentTema,
compromisos: compromisoAccidente,
fecha: lastDayOfTargetMonth,
responsable: 'Miembros del Copasst y Asesor SST'
});
} else {
desarrollo.push({
tema: `En el mes de ${previousMonthName} ${prevMonthYearForAccidents}, No se presentaron accidentes laborales.`,
compromisos: 'Ninguno',
fecha: lastDayOfTargetMonth,
responsable: 'Miembros del Copasst'
});
}
    } catch (accidentOuterErr) {
      sendLog(`[K+AIRSST][COPASST][AUTO_FILL] Error general accidentalidad: ${accidentOuterErr.message}`, 'WARN');
emptyResult.data.warnings.push('No se pudo verificar accidentalidad');
}

// ============================================================
// Desarrollo item 3: Plan de Trabajo Anual
// ============================================================
const completedActs = planActivitiesExecuted.filter(a => a.status === 'Completada');
const programmedActs = planActivitiesExecuted.filter(a => a.status === 'Programada');

let planTema, planCompromisos, planResponsable;
if (planActivitiesExecuted.length === 0) {
  planTema = `No se pudo verificar el estado del Plan de Trabajo Anual para el mes de ${previousMonthName}.`;
  planCompromisos = 'Verificar cumplimiento del Plan de Trabajo';
  planResponsable = 'Responsable del SG-SST';
} else {
  const lines = [];
  lines.push(`Actividades del Plan de Trabajo — ${previousMonthName}:`);
  lines.push('');
  if (completedActs.length > 0) {
    lines.push(`✓ Completadas (${completedActs.length}):`);
    completedActs.forEach((a, i) => {
      lines.push(`  ${i + 1}. ${a.name}`);
    });
  }
  if (programmedActs.length > 0) {
    if (completedActs.length > 0) lines.push('');
    lines.push(`⏱ Programadas (${programmedActs.length}):`);
    const startNum = completedActs.length + 1;
    programmedActs.forEach((a, i) => {
      lines.push(`  ${startNum + i}. ${a.name}`);
    });
  }
  if (completedActs.length === 0 && programmedActs.length === 0) {
    lines.push(`No se ejecutaron actividades del Plan de Trabajo en el mes de ${previousMonthName}.`);
  }
  planTema = lines.join('\n');
  planCompromisos = programmedActs.length > 0 ? 'Seguimiento actividades pendientes' : 'Ninguno';
  planResponsable = (completedActs.length > 0 && completedActs[0].responsible) ? completedActs[0].responsible : 'Responsable del SG-SST';
}

desarrollo.push({
tema: planTema,
compromisos: planCompromisos,
fecha: lastDayOfTargetMonth,
responsable: planResponsable
});

// ============================================================
// Desarrollo item 4: Buzón de Sugerencias
// ============================================================
desarrollo.push({
tema: 'Se revisa el buzón de sugerencias y no se encuentran sugerencias.',
compromisos: 'Ninguno',
fecha: lastDayOfTargetMonth,
responsable: 'Representante del Copasst'
});

// ============================================================
    // PASO 6: Construir respuesta final
    // ============================================================
    const result = {
      success: true,
      data: {
        nextActaNumber,
        lastActaNumber,
        lastActaMonth,
        lastActaMonthNumber,
        lastActaYear,
        targetMonth,
        targetMonthNumber,
        targetYear,
        suggestedDate,
        agenda,
        desarrollo,
        planActivities: planActivitiesExecuted,
        accidents: accidentData ? {
          count: accidentData.count,
          details: accidentData.persons.map(p => ({
            person: p.nombre,
            hasInvestigation: p.hasInvestigation || false,
            investigationStatus: p.investigationStatus || 'no_verificado'
          }))
        } : { count: 0, details: [] },
        warnings: emptyResult.data.warnings
      }
    };

    sendLog(`[K+AIRSST][COPASST][AUTO_FILL][SUCCESS] Acta N°${nextActaNumber}, mes: ${targetMonth} ${targetYear}, agenda: ${agenda.length} items, desarrollo: ${desarrollo.length} items`, 'INFO');
    return result;

  } catch (error) {
    sendLog(`[K+AIRSST][COPASST][AUTO_FILL][ERROR] ${error.message}`, 'ERROR');
    emptyResult.data.warnings.push(`Error: ${error.message}`);
    return emptyResult;
  }
});

// ==========================================================================
// Handler: Ruta de guardado inteligente para Acta COPASST
// Calcula la ruta correcta en el repositorio de la empresa y crea la carpeta
// del año si no existe. Retorna defaultPath para showSaveDialog.
// ==========================================================================
ipcMain.handle('get-copasst-save-path', async (event, companyName, year, monthName, actaNumber) => {
  sendLog(`[K+AIRSST][COPASST][SAVE_PATH][START] Empresa: ${companyName}, Año: ${year}, Mes: ${monthName}, Acta N°: ${actaNumber}`, 'INFO');

  try {
    const basePath = await getCompanyRootPath(companyName);
    if (!basePath) {
      return { success: false, error: { code: 'NO_COMPANY', message: 'Empresa no configurada' } };
    }

    const recursosPath = path.join(basePath, '1. Recursos');
    if (!fs.existsSync(recursosPath)) {
      return { success: false, error: { code: 'NO_RECURSOS', message: 'Carpeta 1. Recursos no encontrada' } };
    }

    const recursosEntries = await fsp.readdir(recursosPath);
    const copasstDir = recursosEntries.find(e => e.includes('1.1.6') && e.toLowerCase().includes('copasst'));

    if (!copasstDir) {
      return { success: false, error: { code: 'NO_COPASST', message: 'Submódulo 1.1.6 COPASST no encontrado' } };
    }

    const copasstFullPath = path.join(recursosPath, copasstDir);
    const yearFolderName = `COPASST ${year}`;
    const yearFolderPath = path.join(copasstFullPath, yearFolderName);

    if (!fs.existsSync(yearFolderPath)) {
      await fsp.mkdir(yearFolderPath, { recursive: true });
      sendLog(`[K+AIRSST][COPASST][SAVE_PATH] Carpeta creada: ${yearFolderPath}`, 'INFO');
    }

    const targetYear = parseInt(year) || new Date().getFullYear();
    const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
    const resolvedMonth = monthName || MESES[new Date().getMonth()];
const defaultFileName = `ACT-FO-029 Acta de Reunión Copasst ${resolvedMonth}.xlsx`;
    const defaultPath = path.join(yearFolderPath, defaultFileName);

    sendLog(`[K+AIRSST][COPASST][SAVE_PATH][SUCCESS] Ruta: ${defaultPath}`, 'INFO');

    return {
      success: true,
      data: {
        yearFolderPath,
        defaultFileName,
        defaultPath
      }
    };
  } catch (error) {
    sendLog(`[K+AIRSST][COPASST][SAVE_PATH][ERROR] ${error.message}`, 'ERROR');
    return { success: false, error: { code: 'INTERNAL', message: error.message } };
  }
});

// ==========================================================================
// Handler: Auto-fill datos para Acta de Convivencia
// ==========================================================================
ipcMain.handle('get-convivencia-auto-fill-data', async (event, companyName) => {
  sendLog(`[K+AIRSST][CONVIVENCIA][AUTO_FILL][START] Empresa: ${companyName}`, 'INFO');

  const MESES_CAPITALIZED = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  const currentYear = new Date().getFullYear();

  const emptyResult = {
    success: true,
    data: {
      nextActaNumber: 1,
      lastActaNumber: 0,
      lastActaMonth: null,
      lastActaMonthNumber: 0,
      lastActaYear: currentYear,
      targetMonth: MESES_CAPITALIZED[new Date().getMonth()],
      targetMonthNumber: new Date().getMonth() + 1,
      targetYear: currentYear,
      suggestedDate: new Date().toISOString().split('T')[0],
      agenda: [],
      desarrollo: [],
      acosoData: { totalComplaints: 0, recentComplaints: [] },
      climaData: { totalCumplimiento: 0, calificacion: 'Sin datos', dimensiones: [] },
      warnings: []
    }
  };

  try {
    // ============================================================
    // Resolucion de rutas de la empresa
    // ============================================================
    const basePath = await getCompanyRootPath(companyName);
    if (!basePath) {
      emptyResult.data.warnings.push('Empresa no configurada');
      return emptyResult;
    }

    const recursosPath = path.join(basePath, '1. Recursos');
    if (!fs.existsSync(recursosPath)) {
      emptyResult.data.warnings.push('Carpeta 1. Recursos no encontrada');
      return emptyResult;
    }

    const recursosEntries = await fsp.readdir(recursosPath);
    const convivenciaDir = recursosEntries.find(e => {
      const lower = e.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      return (e.includes('1.1.8') || lower.includes('1.1.8')) && lower.includes('convivencia');
    });

    if (!convivenciaDir) {
      emptyResult.data.warnings.push('Carpeta Comite de Convivencia no encontrada');
      return emptyResult;
    }

    const convivenciaFullPath = path.join(recursosPath, convivenciaDir);
    sendLog(`[K+AIRSST][CONVIVENCIA][AUTO_FILL] Carpeta Convivencia: ${convivenciaFullPath}`, 'INFO');

    // ============================================================
    // PASO 1: Encontrar ultima acta y calcular consecutivo
    // ============================================================
    let lastActaNumber = 0;
    let lastActaMonth = null;
    let lastActaMonthNumber = 0;
    let lastActaYear = 0;
    let latestActa = null;

    const yearFoldersToScan = [currentYear, currentYear - 1];
    const allActas = [];

    for (const year of yearFoldersToScan) {
      const yearFolderPath = path.join(convivenciaFullPath, `CONVIVENCIA ${year}`);
      if (!fs.existsSync(yearFolderPath)) continue;

      const actasInYear = getActasInYearFolder(yearFolderPath);
      for (const acta of actasInYear) {
        allActas.push({ ...acta, year });
      }
    }

    if (allActas.length > 0) {
      allActas.sort((a, b) => {
        if (b.year !== a.year) return b.year - a.year;
        return monthToNumber(b.month) - monthToNumber(a.month);
      });

      latestActa = allActas[0];
      lastActaMonth = latestActa.month;
      lastActaMonthNumber = monthToNumber(latestActa.month);
      lastActaYear = latestActa.year;

      const lastActaFilePath = path.join(
        convivenciaFullPath,
        `CONVIVENCIA ${latestActa.year}`,
        latestActa.fileName
      );

      if (fs.existsSync(lastActaFilePath) && lastActaFilePath.toLowerCase().endsWith('.xlsx')) {
        try {
          const ExcelJS = require('exceljs');
          const workbook = new ExcelJS.Workbook();
          const fileBuffer = await fsp.readFile(lastActaFilePath);
          await workbook.xlsx.load(fileBuffer);
          const worksheet = workbook.worksheets[0];

          if (worksheet) {
            const actaNumCell = worksheet.getCell(7, 5); // E7 en Excel = row 7, col 5
            const cellValue = actaNumCell.value;
            if (cellValue !== null && cellValue !== undefined) {
              const parsed = parseInt(String(cellValue).trim());
              if (!isNaN(parsed) && parsed > 0) {
                lastActaNumber = parsed;
                sendLog(`[K+AIRSST][CONVIVENCIA][AUTO_FILL] Consecutivo leido: ${lastActaNumber} de ${latestActa.fileName}`, 'INFO');
              }
            }
          }
        } catch (excelErr) {
          sendLog(`[K+AIRSST][CONVIVENCIA][AUTO_FILL] Error leyendo Excel: ${excelErr.message}`, 'WARN');
          emptyResult.data.warnings.push('No se pudo leer consecutivo del Excel anterior');
        }
      }
    }

 const nextActaNumber = lastActaNumber + 1;

 // ============================================================
 // PASO 2: Calcular mes objetivo y fecha sugerida
 //          Ciclo de reuniones: Feb(2), May(5), Aug(8), Nov(11)
 // ============================================================
 const CONVIVENCIA_CYCLE_MONTHS = [2, 5, 8, 11];
 let targetMonthNumber, targetYear;

 function getNextConvivenciaMonth(refMonth, refYear) {
 const idx = CONVIVENCIA_CYCLE_MONTHS.indexOf(refMonth);
 if (idx !== -1) {
 const nextIdx = (idx + 1) % CONVIVENCIA_CYCLE_MONTHS.length;
 const nextYear = nextIdx === 0 ? refYear + 1 : refYear;
 return { month: CONVIVENCIA_CYCLE_MONTHS[nextIdx], year: nextYear };
 }
 const next = CONVIVENCIA_CYCLE_MONTHS.find(m => m > refMonth);
 if (next) return { month: next, year: refYear };
 return { month: CONVIVENCIA_CYCLE_MONTHS[0], year: refYear + 1 };
 }

 if (lastActaMonthNumber > 0 && lastActaYear > 0) {
 const next = getNextConvivenciaMonth(lastActaMonthNumber, lastActaYear);
 targetMonthNumber = next.month;
 targetYear = next.year;
 } else {
 const currentMonth = new Date().getMonth() + 1;
 const next = getNextConvivenciaMonth(currentMonth - 1, currentYear);
 if (next.month >= currentMonth) {
 targetMonthNumber = next.month;
 targetYear = next.year;
 } else {
 const nextAfter = getNextConvivenciaMonth(currentMonth, currentYear);
 targetMonthNumber = nextAfter.month;
 targetYear = nextAfter.year;
 }
 }

    const targetMonth = numberToMonth(targetMonthNumber);
    const suggestedDate = getFirstBusinessDay(targetYear, targetMonthNumber);
    const lastDayOfTargetMonth = getLastDayOfMonth(targetYear, targetMonthNumber);

    function getFirstBusinessDay(year, month) {
      for (let day = 1; day <= 5; day++) {
        const date = new Date(year, month - 1, day);
        const dayOfWeek = date.getDay();
        if (dayOfWeek !== 0 && dayOfWeek !== 6) {
          return date.toISOString().split('T')[0];
        }
      }
      return new Date(year, month - 1, 6).toISOString().split('T')[0];
    }

    function getLastDayOfMonth(year, month) {
      const date = new Date(year, month, 0);
      return date.toISOString().split('T')[0];
    }

    // ============================================================
    // PASO 3: Construir agenda (4 items fijos)
    // ============================================================
    const previousMonthName = numberToMonth(targetMonthNumber === 1 ? 12 : targetMonthNumber - 1);
    const previousMonthYear = targetMonthNumber === 1 ? targetYear - 1 : targetYear;

    const agenda = [
      {
        tema: 'Verificacion del Quorum',
        duracion: '00:10 Minutos',
        lider: 'Representante del Comite'
      },
      {
        tema: 'Saludos e inicio de reunion',
        duracion: '00:10 Minutos',
        lider: 'Representante del Comite'
      },
      {
        tema: 'Programa de bienestar y Temas Varios',
        duracion: '00:30 Minutos',
        lider: 'Representante del Comite'
      },
      {
        tema: 'Varios',
        duracion: '00:10 Minutos',
        lider: 'Representante del Comite'
      }
    ];

// ============================================================
// PASO 4: Leer datos del SVE Psicosocial (.xlsb)
// ============================================================
let acosoData = { totalComplaints: 0, recentComplaints: [], periodComplaints: [] };
let climaData = { totalCumplimiento: 0, calificacion: 'Sin datos', dimensiones: [] };
let planSveData = { activities: [], totalProgramadas: 0, totalEjecutadas: 0 };

const CONVIVENCIA_PERIOD_MAP = { 2: [12, 1], 5: [3, 4], 8: [6, 7], 11: [9, 10] };
const [periodStartMonth, periodEndMonth] = CONVIVENCIA_PERIOD_MAP[targetMonthNumber] || [targetMonthNumber === 1 ? 12 : targetMonthNumber - 1, targetMonthNumber === 1 ? 12 : targetMonthNumber - 1];
const periodStartMonthYear = periodStartMonth > targetMonthNumber ? targetYear - 1 : targetYear;
const periodEndMonthYear = periodEndMonth < periodStartMonth ? (periodEndMonth >= targetMonthNumber ? targetYear - 1 : targetYear) : targetYear;
const dateFrom = `${periodStartMonthYear}-${String(periodStartMonth).padStart(2, '0')}-01`;
const dateTo = getLastDayOfMonth(periodEndMonthYear, periodEndMonth);

    try {
      const saludPath = path.join(basePath, '3. Gestión de la Salud');
      const normalize = (str) => str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

      let sveFolderPath = null;
      if (fs.existsSync(saludPath)) {
        const saludEntries = await fsp.readdir(saludPath);
        const medicinaFolder = saludEntries.find(e => normalize(e).includes('3.1.2') || normalize(e).includes('medicina preventiva'));

        if (medicinaFolder) {
          const medicinaPath = path.join(saludPath, medicinaFolder);
          const medicinaEntries = await fsp.readdir(medicinaPath);
          const sveFolder = medicinaEntries.find(e => normalize(e).includes('sve') && normalize(e).includes('psicosocial'));

          if (sveFolder) {
            sveFolderPath = path.join(medicinaPath, sveFolder);
          }
        }
      }

      if (sveFolderPath && fs.existsSync(sveFolderPath)) {
        const sveFiles = await fsp.readdir(sveFolderPath);
        const xlsbFile = sveFiles.find(f =>
          !f.startsWith('~$') &&
          f.toLowerCase().endsWith('.xlsb') &&
          (normalize(f).includes('psicosicla') || normalize(f).includes('psicosocial'))
        );

        if (xlsbFile) {
          const xlsbPath = path.join(sveFolderPath, xlsbFile);
          sendLog(`[K+AIRSST][CONVIVENCIA][AUTO_FILL] SVE Psicosocial encontrado: ${xlsbPath}`, 'INFO');

          // Paso 4a: Refresh de Power Query
          try {
            await refreshExcelPowerQuery(xlsbPath);
            sendLog(`[K+AIRSST][CONVIVENCIA][AUTO_FILL] Power Query actualizado`, 'INFO');
          } catch (pqErr) {
            sendLog(`[K+AIRSST][CONVIVENCIA][AUTO_FILL] Power Query refresh falló (continuando sin refresh): ${pqErr.message}`, 'WARN');
            emptyResult.data.warnings.push('No se pudo actualizar Power Query del SVE Psicosocial');
          }

          // Paso 4b: Ejecutar script Python para leer .xlsb
const pythonPath = await getPython();
    const scriptPath = getPythonScriptPath('read_sve_psicosocial.py');
          const tempDir = app.getPath('temp');
          const outputJsonPath = path.join(tempDir, `sve_psicosocial_${Date.now()}.json`);

          const { stdout, stderr } = await execFilePromise(pythonPath, [scriptPath, xlsbPath, outputJsonPath, String(periodStartMonth), String(periodEndMonth), dateFrom, dateTo]);

          if (stderr) {
            sendLog(`[K+AIRSST][CONVIVENCIA][AUTO_FILL] Python stderr: ${stderr}`, 'WARN');
          }

          if (fs.existsSync(outputJsonPath)) {
            try {
              const rawData = await fsp.readFile(outputJsonPath, 'utf8');
              const parsed = JSON.parse(rawData);

if (parsed && parsed.payload && parsed.payload.success) {
                    acosoData = parsed.payload.acosoData || acosoData;
                    climaData = parsed.payload.climaData || climaData;
                    planSveData = parsed.payload.planData || planSveData;
                    sendLog(`[K+AIRSST][CONVIVENCIA][AUTO_FILL] Datos SVE leidos: ${acosoData.totalComplaints} quejas, Clima: ${climaData.calificacion} ${climaData.totalCumplimiento}%, Plan SVE: ${planSveData.activities.length} actividades, Quejas periodo: ${(acosoData.periodComplaints || []).length}`, 'INFO');
              }
            } finally {
              try { fs.unlinkSync(outputJsonPath); } catch (_) {}
            }
          }
        } else {
          sendLog(`[K+AIRSST][CONVIVENCIA][AUTO_FILL] Archivo .xlsb no encontrado en SVE Psicosocial`, 'WARN');
          emptyResult.data.warnings.push('Archivo SVE Psicosocial .xlsb no encontrado');
        }
      } else {
        sendLog(`[K+AIRSST][CONVIVENCIA][AUTO_FILL] Carpeta SVE PSICOSOCIAL no encontrada`, 'WARN');
        emptyResult.data.warnings.push('Carpeta SVE PSICOSOCIAL no encontrada');
      }
    } catch (sveErr) {
      sendLog(`[K+AIRSST][CONVIVENCIA][AUTO_FILL] Error leyendo SVE Psicosocial: ${sveErr.message}`, 'ERROR');
      emptyResult.data.warnings.push('No se pudieron leer datos del SVE Psicosocial');
    }

    // ============================================================
    // PASO 5: Construir items de desarrollo (5 items)
    // ============================================================
    const desarrollo = [];

// Item 1: Revision del Acta Anterior + Actividades del Plan SVE Psicosocial
const planSveActivities = planSveData.activities || [];
const executedActs = planSveActivities.filter(a => a.ae === 1);
const programmedActs = planSveActivities.filter(a => a.ap === 1 && a.ae === 0);
const periodStartMonthName = numberToMonth(periodStartMonth);
const periodEndMonthName = numberToMonth(periodEndMonth);
const periodLabel = periodStartMonth === periodEndMonth ? periodStartMonthName : `${periodStartMonthName} a ${periodEndMonthName}`;

if (planSveActivities.length > 0) {
const lines = [];
lines.push(`Actividades del Plan SVE Psicosocial — Periodo: ${periodLabel}:`);
lines.push('');
if (executedActs.length > 0) {
lines.push(`✓ Ejecutadas (${executedActs.length}):`);
executedActs.forEach((a, i) => {
lines.push(` ${i + 1}. ${a.name}`);
});
}
if (programmedActs.length > 0) {
if (executedActs.length > 0) lines.push('');
lines.push(`⏱ Programadas (${programmedActs.length}):`);
const startNum = executedActs.length + 1;
programmedActs.forEach((a, i) => {
lines.push(` ${startNum + i}. ${a.name}`);
});
}
if (executedActs.length === 0 && programmedActs.length === 0) {
lines.push(`No se ejecutaron actividades del Plan SVE Psicosocial en el periodo ${periodLabel}.`);
}
    desarrollo.push({
        tema: lines.join('\n'),
        compromisos: programmedActs.length > 0 ? 'Seguimiento actividades pendientes' : 'Ninguno',
        fecha: lastDayOfTargetMonth,
        responsable: (executedActs.length > 0 && executedActs[0].responsable) ? executedActs[0].responsable : 'Coordinador SST'
    });
} else {
    desarrollo.push({
        tema: 'Revision del Acta Anterior, se continuan con las actividades contempladas en el plan de trabajo del SVE Psicosocial.',
        compromisos: 'Ninguno',
        fecha: lastDayOfTargetMonth,
        responsable: 'Miembros del Comite de Convivencia'
    });
}

// Item 2: Reporte de Quejas de Acoso Laboral
const periodComplaints = acosoData.periodComplaints || [];
if (periodComplaints.length > 0) {
let temaAcoso = `Se revisan las quejas registradas en el link de Reporte de Queja por Presunto Acoso. Se evidencian ${periodComplaints.length} queja(s) registrada(s) en el periodo:\n`;
      periodComplaints.forEach((c, idx) => {
        temaAcoso += `${idx + 1}. ${c.tipoSituacion || 'Sin tipo'} - ${c.nombre || 'Denunciante anonimo'}`;
        if (c.fechaOcurrencia) {
          const parts = c.fechaOcurrencia.split('-');
          const formatted = parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : c.fechaOcurrencia;
          temaAcoso += ` [Fecha: ${formatted}]`;
        }
        if (c.involucrado) temaAcoso += ` (Presunto involucrado: ${c.involucrado})`;
        temaAcoso += '\n';
      });
      desarrollo.push({
        tema: temaAcoso.trim(),
        compromisos: 'Activar protocolo de prevencion de acoso laboral, brindar apoyo y soporte psicologico con la ARL',
        fecha: lastDayOfTargetMonth,
        responsable: 'Presidente del Comite de Convivencia'
      });
    } else {
      desarrollo.push({
        tema: 'Se revisan las quejas registradas en el link de Reporte de Queja por Presunto Acoso. No se evidencian quejas registradas en el periodo.',
        compromisos: 'Ninguno',
        fecha: lastDayOfTargetMonth,
        responsable: 'Presidente del Comite de Convivencia'
      });
    }

    // Item 3: Resultados Encuesta de Clima Laboral
    const climaDims = climaData.dimensiones || [];
    const totalCumpl = climaData.totalCumplimiento || 0;
    const califGeneral = climaData.calificacion || 'Sin datos';

    if (totalCumpl > 0) {
      let temaClima = `Resultados Encuesta de Clima Laboral: ${califGeneral} (${totalCumpl}%).\nDimensiones evaluadas:\n`;
      const dimsDeficienteRegular = [];
      climaDims.forEach(d => {
        temaClima += `- ${d.nombre}: ${d.cumplimiento}% (${d.calificacion})\n`;
        if (d.calificacion === 'Deficiente' || d.calificacion === 'Regular') {
          dimsDeficienteRegular.push(d.nombre);
        }
      });
      const compromisoClima = dimsDeficienteRegular.length > 0
        ? `Seguimiento a dimensiones con calificacion Regular/Deficiente: ${dimsDeficienteRegular.join(', ')}`
        : 'Ninguno';
      desarrollo.push({
        tema: temaClima.trim(),
        compromisos: compromisoClima,
        fecha: lastDayOfTargetMonth,
        responsable: 'Coordinador SST'
      });
    } else {
      desarrollo.push({
        tema: 'No se pudieron verificar los resultados de la Encuesta de Clima Laboral. Se recomienda realizar la encuesta y registrar los resultados en el SVE Psicosocial.',
        compromisos: 'Realizar encuesta de clima laboral',
        fecha: lastDayOfTargetMonth,
        responsable: 'Coordinador SST'
      });
    }

    // Item 4: Programa de Bienestar
    desarrollo.push({
      tema: 'Se revisa el Programa de Bienestar Laboral, se continuan desarrollando las actividades programadas.',
      compromisos: 'Ninguno',
      fecha: lastDayOfTargetMonth,
      responsable: 'Coordinador SST'
    });

// Item 5: Temas Varios
if (periodComplaints.length > 0) {
      desarrollo.push({
        tema: 'Temas Varios: Se revisan la existencia de solicitudes o quejas sobre Acoso Laboral, se evidencia(n) queja(s) registrada(s) en el link de Reporte de Queja por Presunto Acoso. Se procedio en activar el protocolo de prevencion de acoso laboral, se brindo apoyo y soporte psicologico con la Asesoria de la ARL y se brindo orientacion sobre el debido proceso.',
        compromisos: 'Solicitar a la profesional de la ARL soporte de atencion y orientacion sobre el caso presentado.',
        fecha: lastDayOfTargetMonth,
        responsable: 'Presidente del Comite de Convivencia'
      });
    } else {
      desarrollo.push({
        tema: 'Temas Varios: Se revisan la existencia de solicitudes o quejas sobre Acoso Laboral, no se evidencian quejas registradas en el periodo.',
        compromisos: 'Ninguno',
        fecha: lastDayOfTargetMonth,
        responsable: 'Presidente del Comite de Convivencia'
      });
    }

    // ============================================================
    // PASO 6: Construir respuesta final
    // ============================================================
    const result = {
      success: true,
      data: {
        nextActaNumber,
        lastActaNumber,
        lastActaMonth,
        lastActaMonthNumber,
        lastActaYear,
        targetMonth,
        targetMonthNumber,
        targetYear,
        suggestedDate,
        agenda,
        desarrollo,
        acosoData,
        climaData,
        planSveActivities,
        warnings: emptyResult.data.warnings
      }
    };

    sendLog(`[K+AIRSST][CONVIVENCIA][AUTO_FILL][SUCCESS] Acta N${nextActaNumber} - ${targetMonth} ${targetYear}`, 'INFO');
    return result;

  } catch (error) {
    sendLog(`[K+AIRSST][CONVIVENCIA][AUTO_FILL][ERROR] ${error.message}`, 'ERROR');
    emptyResult.data.warnings.push(`Error: ${error.message}`);
    return emptyResult;
  }
});

// ==========================================================================
// Handler: Ruta de guardado para Acta de Convivencia
// ==========================================================================
ipcMain.handle('get-convivencia-save-path', async (event, companyName, year, monthName) => {
  sendLog(`[K+AIRSST][CONVIVENCIA][SAVE_PATH][START] Empresa: ${companyName}, Ano: ${year}, Mes: ${monthName}`, 'INFO');

  try {
    const basePath = await getCompanyRootPath(companyName);
    if (!basePath) {
      return { success: false, error: { code: 'NO_COMPANY', message: 'Empresa no configurada' } };
    }

    const recursosPath = path.join(basePath, '1. Recursos');
    if (!fs.existsSync(recursosPath)) {
      return { success: false, error: { code: 'NO_RECURSOS', message: 'Carpeta 1. Recursos no encontrada' } };
    }

    const recursosEntries = await fsp.readdir(recursosPath);
    const normalize = (str) => str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const convivenciaDir = recursosEntries.find(e => {
      const lower = normalize(e);
      return (e.includes('1.1.8') || lower.includes('1.1.8')) && lower.includes('convivencia');
    });

    if (!convivenciaDir) {
      return { success: false, error: { code: 'NO_CONVIVENCIA', message: 'Submodulo 1.1.8 Comite de Convivencia no encontrado' } };
    }

    const convivenciaFullPath = path.join(recursosPath, convivenciaDir);
    const yearFolderName = `CONVIVENCIA ${year}`;
    const yearFolderPath = path.join(convivenciaFullPath, yearFolderName);

    if (!fs.existsSync(yearFolderPath)) {
      await fsp.mkdir(yearFolderPath, { recursive: true });
      sendLog(`[K+AIRSST][CONVIVENCIA][SAVE_PATH] Carpeta creada: ${yearFolderPath}`, 'INFO');
    }

    const targetYear = parseInt(year) || new Date().getFullYear();
    const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
    const resolvedMonth = monthName || MESES[new Date().getMonth()];
    const defaultFileName = `GI-FO-029 ACTA DE REUNION CONVIVENCIA ${resolvedMonth}.xlsx`;
    const defaultPath = path.join(yearFolderPath, defaultFileName);

    sendLog(`[K+AIRSST][CONVIVENCIA][SAVE_PATH][SUCCESS] Ruta: ${defaultPath}`, 'INFO');

    return {
      success: true,
      data: {
        yearFolderPath,
        defaultFileName,
        defaultPath
      }
    };
  } catch (error) {
    sendLog(`[K+AIRSST][CONVIVENCIA][SAVE_PATH][ERROR] ${error.message}`, 'ERROR');
    return { success: false, error: { code: 'INTERNAL', message: error.message } };
  }
});

// --- Manejador para reiniciar la aplicación ---


// ==========================================================================
// Handler: Estadísticas de Remisiones Médicas (Optimizado con Caché)
// ==========================================================================
ipcMain.handle('get-remisiones-stats', async (event, companyName) => {
  try {
    const configData = await fsp.readFile(configPath, 'utf8').catch(() => '{}');
    const config = JSON.parse(configData);

    let basePath = config.companyPaths?.[companyName]?.root || config.companyPaths?.[companyName]?.ruta_base;
    if (!basePath) return { success: false, error: 'Empresa no configurada' };

    const fileName = 'GI-FO-012 CONTROL DE REMISIONES.xlsx';
    const excelFilePath = await findFileRecursive(basePath, fileName);

    if (!excelFilePath) return { success: true, data: { total: 0, mesActual: 0 } };

    const cacheKey = `remisiones_${companyName.toUpperCase()}`;
    
    const resultData = await getCachedStats(cacheKey, [excelFilePath], async () => {
      const workbook = xlsx.readFile(excelFilePath);
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = xlsx.utils.sheet_to_json(worksheet, { header: 1 });

      const today = new Date();
      const currentMonth = today.getMonth() + 1;
      const currentYear = today.getFullYear();

      let total = 0;
      let mesActual = 0;

      // Omitir encabezados (asumiendo que los datos reales empiezan después de la fila 1)
      for (let i = 1; i < rows.length; i++) {
        const row = rows[i];
        if (!row || !row[0]) continue; // ID o Fecha

        total++;

        // La fecha suele estar en la columna B (índice 1) en GI-FO-012
        let rowDate = null;
        const dateVal = row[1];
        if (typeof dateVal === 'number') {
          const d = xlsx.SSF.parse_date_code(dateVal);
          rowDate = new Date(d.y, d.m - 1, d.d);
        } else if (dateVal instanceof Date) {
          rowDate = dateVal;
        }

        if (rowDate && rowDate.getFullYear() === currentYear && (rowDate.getMonth() + 1) === currentMonth) {
          mesActual++;
        }
      }

      return { total, mesActual, month: today.toLocaleString('es-ES', { month: 'long' }) };
    });

    return { success: true, data: resultData };
  } catch (error) {
    console.error('[REM-STATS] Error:', error);
    return { success: false, error: error.message };
  }
});

// REPLACEMENT_MARKER_FOR_REFRESH_APP

// Manejador para duplicar archivo de presupuesto con nuevo año
ipcMain.handle('duplicate-budget-file', async (event, { currentFilePath, newYear }) => {
    try {
        sendLog(`[MAIN] Iniciando duplicación de archivo: ${currentFilePath} con nuevo año: ${newYear}`, 'INFO');

        // Verificar que el archivo original exista
        await fsp.access(currentFilePath);
        sendLog(`[MAIN] Archivo original verificado: ${currentFilePath}`, 'DEBUG');

        // Extraer directorio y nombre base del archivo
        const dirPath = path.dirname(currentFilePath);
        const fileExtension = path.extname(currentFilePath);
        const fileNameWithoutExt = path.basename(currentFilePath, fileExtension);

        sendLog(`[MAIN] Directorio: ${dirPath}, Nombre base: ${fileNameWithoutExt}, Extensión: ${fileExtension}`, 'DEBUG');

        // Extraer el año actual del nombre del archivo si existe
        const yearMatch = fileNameWithoutExt.match(/(20\d{2})/);
        let newFileName;

        if (yearMatch) {
            // Si el nombre del archivo contiene un año, reemplazarlo con el nuevo año
            const currentYear = yearMatch[1];
            newFileName = fileNameWithoutExt.replace(currentYear, newYear) + fileExtension;
            sendLog(`[MAIN] Año encontrado en el nombre: ${currentYear}, nuevo nombre: ${newFileName}`, 'DEBUG');
        } else {
            // Si no hay año en el nombre, agregar el año al final
            newFileName = `${fileNameWithoutExt}_${newYear}${fileExtension}`;
            sendLog(`[MAIN] No se encontró año en el nombre, nuevo nombre: ${newFileName}`, 'DEBUG');
        }

        // Ruta del nuevo archivo
        const newFilePath = path.join(dirPath, newFileName);
        sendLog(`[MAIN] Ruta del nuevo archivo: ${newFilePath}`, 'DEBUG');

        // Verificar si el nuevo archivo ya existe
        if (fs.existsSync(newFilePath)) {
            const errorMsg = `Ya existe un archivo con el nombre "${newFileName}" en la carpeta.`;
            sendLog(`[MAIN] Error: ${errorMsg}`, 'ERROR');
            throw new Error(errorMsg);
        }

        // Copiar el archivo original al nuevo archivo
        fs.copyFileSync(currentFilePath, newFilePath);
        sendLog(`[MAIN] Archivo copiado exitosamente`, 'DEBUG');

        // Verificar que el archivo se haya creado
        await fsp.access(newFilePath);
        sendLog(`[MAIN] Archivo nuevo verificado: ${newFilePath}`, 'DEBUG');

        sendLog(`[MAIN] Archivo de presupuesto duplicado exitosamente: ${currentFilePath} -> ${newFilePath}`, 'INFO');

        return {
            success: true,
            newFilePath: newFilePath,
            newFileName: newFileName,
            message: `Archivo duplicado exitosamente como "${newFileName}"`
        };
    } catch (error) {
        sendLog(`[MAIN] Error duplicando archivo de presupuesto: ${error.message}`, 'ERROR');
        return { success: false, error: error.message };
    }
});

// Manejador para obtener datos detallados de inducciones
ipcMain.handle('get-inducciones-data', async (event, companyName) => {
  sendLog(`[MAIN] Obteniendo datos DETALLADOS de inducciones para: ${companyName}`, 'INFO');
  try {
    const rootPath = await getCompanyRootPath(companyName);
    if (!rootPath) throw new Error(`No se encontró ruta raíz para la empresa: ${companyName}`);

    const recursosPath = path.join(rootPath, '1. Recursos');
    let targetPath = path.join(recursosPath, '1.1 Inducción y Reinducción');

    sendLog(`[MAIN] Buscando carpeta inducciones en: ${recursosPath}`, 'DEBUG');

    if (!fs.existsSync(targetPath)) {
      sendLog(`[MAIN] Ruta estándar no existe, buscando alternativas...`, 'DEBUG');
      if (fs.existsSync(recursosPath)) {
        const subs = await fsp.readdir(recursosPath);
        sendLog(`[MAIN] Subcarpetas encontradas: ${subs.join(', ')}`, 'DEBUG');
        
        // Normalizar nombres (quitar tildes) para comparación
        const normalize = (str) => str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        
        // PRIORIDAD 1: Buscar carpeta que contenga "induccion" o "reinduccion" (con o sin tildes)
        const indFolder = subs.find(s => {
          const norm = normalize(s);
          return norm.includes('induccion') || norm.includes('reinduccion');
        });
        
        // PRIORIDAD 2: Si no, buscar carpeta 1.1 o 1.2 que contenga "induccion"
        const indFolderNumeric = subs.find(s => {
          const norm = normalize(s);
          return (s.startsWith('1.1') || s.startsWith('1.2')) && norm.includes('induccion');
        });
        
        // PRIORIDAD 3: Si no, buscar cualquier carpeta 1.1
        const fallbackFolder = subs.find(s => s.includes('1.1') || normalize(s).includes('inducci'));
        
        const finalFolder = indFolder || indFolderNumeric || fallbackFolder;
        
        sendLog(`[MAIN] Carpeta de inducciones encontrada: ${finalFolder || 'NINGUNA'}`, 'DEBUG');
        if (finalFolder) targetPath = path.join(recursosPath, finalFolder);
      }
    }

    if (!fs.existsSync(targetPath)) {
      sendLog(`[MAIN] ERROR: No se encontró carpeta de inducciones. Ruta buscada: ${targetPath}`, 'ERROR');
      throw new Error('No se encontró la carpeta de inducciones');
    }

    const files = await fsp.readdir(targetPath);
    sendLog(`[MAIN] Archivos en carpeta inducciones: ${files.join(', ')}`, 'DEBUG');
    
    // Buscar archivo Excel de inducciones con múltiples variaciones
    const excelFile = files.find(f => {
        if (!f.startsWith('~$') && (f.endsWith('.xlsx') || f.endsWith('.xls'))) {
            const lowerName = f.toLowerCase();
            // Buscar variaciones: inducción, induccion, inducciones, fo-046, 046, registro
            return lowerName.includes('inducción') ||
                   lowerName.includes('induccion') || 
                   lowerName.includes('inducciones') ||
                   lowerName.includes('fo-046') || 
                   lowerName.includes('fo_046') ||
                   lowerName.includes('046') ||
                   lowerName.includes('registro');  // Para archivos como "Registro de Inducción"
        }
        return false;
    });
    
    sendLog(`[MAIN] Archivo Excel encontrado: ${excelFile || 'NINGUNO'}`, 'DEBUG');

    if (!excelFile) throw new Error('No se encontró el archivo Excel de inducciones (FO-046)');

    const filePath = path.join(targetPath, excelFile);
    const wb = xlsx.readFile(filePath);
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rawData = xlsx.utils.sheet_to_json(ws, { header: 1 });

    const inducciones = [];
    // Según backup, los datos reales empiezan en la fila 2 (índice 1)
    for (let i = 1; i < rawData.length; i++) {
        const row = rawData[i];
        if (!row) continue;

        // Empleado en Col G (índice 6)
        const empleado = row[6] ? String(row[6]).trim() : '';
        if (!empleado || empleado === 'Nombre del empleado' || empleado === '') continue;

        // Detener si es la fila de totalizadores
        if (empleado.toLowerCase().includes('total inducciones')) break;
        
        // Saltar fila de encabezados (puede variar entre empresas)
        const lowerRow = row.join(' ').toLowerCase();
        if (lowerRow.includes('fecha de ingreso') || 
            lowerRow.includes('nombre completo') || 
            lowerRow.includes('cedula') || 
            lowerRow.includes('cargo') ||
            lowerRow.includes('fecha') && lowerRow.includes('empleado')) {
            continue;
        }

        // Fecha en Col D (índice 3)
        let fecha = row[3];
        if (typeof fecha === 'number') {
            const dateCode = xlsx.SSF.parse_date_code(fecha);
            fecha = `${dateCode.y}-${String(dateCode.m).padStart(2, '0')}-${String(dateCode.d).padStart(2, '0')}`;
        } else if (fecha instanceof Date) {
            fecha = fecha.toISOString().split('T')[0];
        }

        // Mapeo según Backup:
        // Col B (1): Puntaje
        // Col C (2): Estado
        // Col E (4): Año
        // Col H (7): Cédula
        // Col I (8): Cargo
        // Col L (11): Género

let rawScore = row[1];
let numericScore = 0;
if (typeof rawScore === 'number') {
  numericScore = rawScore;
} else if (typeof rawScore === 'string') {
  const parsed = parseFloat(rawScore);
  numericScore = isNaN(parsed) ? 0 : parsed;
}
let status;
const colC = row[2] ? row[2].toString().toLowerCase().trim() : '';
if (colC.includes('aprob') && !colC.includes('reprob')) {
  status = 'approved';
} else if (colC.includes('reprob')) {
  status = 'failed';
} else {
  status = numericScore >= 20 ? 'approved' : 'failed';
}
inducciones.push({
  id: i,
  date: fecha || '',
  year: row[4] || '',
  name: empleado,
  idCard: row[7] || 'N/A',
  position: row[8] || 'N/A',
  gender: row[11] || '',
score: numericScore,
status: status
});
}

return { success: true, data: inducciones, filePath };
} catch (error) {
sendLog(`[MAIN] Error en get-inducciones-data: ${error.message}`, 'ERROR');
return { success: false, error: error.message };
}
});
// INDUCCIONES - Actualizar Excel Power Query (COM Automation via VBScript)
// ============================================================================
async function refreshExcelPowerQuery(filePath) {
  return new Promise((resolve, reject) => {
    sendLog(`[EXCEL COM] Iniciando actualización de Power Query`, 'INFO');
    sendLog(`[EXCEL COM] Ruta del archivo: ${filePath}`, 'DEBUG');
    
    // Crear archivo VBScript temporal
    const vbsPath = path.join(os.tmpdir(), `refresh_excel_${Date.now()}.vbs`);
    
    // Script VBScript que recibe la ruta como argumento
    const vbsScript = `
On Error Resume Next

Dim excelApp
Dim workbook
Dim fso
Dim filePath

' Obtener ruta desde argumento
If WScript.Arguments.Count = 0 Then
    WScript.Echo "ERROR: No se proporcionó ruta de archivo"
    WScript.Quit 1
End If
filePath = WScript.Arguments(0)

' Crear FileSystemObject para verificar archivo
Set fso = CreateObject("Scripting.FileSystemObject")

' Verificar que el archivo existe
If Not fso.FileExists(filePath) Then
    WScript.Echo "ERROR: El archivo no existe: " & filePath
    WScript.Quit 1
End If

' Crear instancia de Excel
Set excelApp = CreateObject("Excel.Application")

If Err.Number <> 0 Then
    WScript.Echo "ERROR: No se pudo crear Excel.Application - " & Err.Description
    WScript.Quit 1
End If

excelApp.Visible = False
excelApp.DisplayAlerts = False

' Abrir libro
Set workbook = excelApp.Workbooks.Open(filePath)

If Err.Number <> 0 Then
    WScript.Echo "ERROR: No se pudo abrir el archivo - " & Err.Description
    If Not workbook Is Nothing Then workbook.Close False
    excelApp.Quit
    WScript.Quit 1
End If

' Actualizar todas las consultas (Power Query)
workbook.RefreshAll

' Esperar a que termine la actualización (máximo 60 segundos)
Dim timeout, startTime, elapsedTime
timeout = 60
startTime = Timer

Do While excelApp.BackgroundQueryDownloading
    WScript.Sleep 500
    elapsedTime = Timer - startTime
    If elapsedTime < 0 Then elapsedTime = elapsedTime + 86400 ' Manejar medianoche
    If elapsedTime > timeout Then
        WScript.Echo "WARNING: Timeout de actualización alcanzado"
        Exit Do
    End If
Loop

' Esperar un poco más para asegurar que los datos se carguen
WScript.Sleep 2000

' Guardar y cerrar
workbook.Save
workbook.Close

excelApp.Quit

' Liberar objetos
Set workbook = Nothing
Set excelApp = Nothing
Set fso = Nothing

WScript.Echo "SUCCESS: Power Query actualizado correctamente"
WScript.Quit 0
`;

    // Escribir archivo VBS
    fs.writeFile(vbsPath, vbsScript, { encoding: 'utf8' }, (err) => {
      if (err) {
        sendLog(`[EXCEL COM] Error al crear VBS: ${err.message}`, 'ERROR');
        reject(new Error('No se pudo crear script temporal'));
        return;
      }

      // Ejecutar VBScript con cscript, pasando la ruta como argumento
      const vbsProcess = spawn('cscript.exe', [vbsPath, '//Nologo', filePath], {
        windowsHide: true
      });
      
      let output = '';
      let errorOutput = '';

      vbsProcess.stdout.on('data', (data) => {
        const text = data.toString();
        output += text;
        sendLog(`[EXCEL COM] STDOUT: ${text.trim()}`, 'INFO');
      });

      vbsProcess.stderr.on('data', (data) => {
        const text = data.toString();
        errorOutput += text;
        sendLog(`[EXCEL COM] STDERR: ${text.trim()}`, 'ERROR');
      });

      vbsProcess.on('close', (code) => {
        // Limpiar archivo temporal
        try {
          fs.unlinkSync(vbsPath);
        } catch (e) {
          // Ignorar error al limpiar
        }

        if (code === 0 || output.includes('SUCCESS')) {
          sendLog(`[EXCEL COM] Actualización completada exitosamente`, 'INFO');
          resolve({ success: true, message: 'Power Query actualizado correctamente' });
        } else {
          sendLog(`[EXCEL COM] Error en actualización (código ${code}): ${errorOutput || output}`, 'ERROR');
          reject(new Error(`Error al actualizar Excel: ${errorOutput || output || 'Código de error: ' + code}`));
        }
      });

      vbsProcess.on('error', (err) => {
        sendLog(`[EXCEL COM] Error al ejecutar VBScript: ${err.message}`, 'ERROR');
        reject(new Error(`No se pudo ejecutar VBScript: ${err.message}`));
      });
    });
  });
}

// ============================================================================
// INDUCCIONES - Verificar cambios en el archivo (para sincronización)
// ============================================================================
ipcMain.handle('check-inducciones-changes', async (event, companyName, lastKnownHash) => {
  sendLog(`[MAIN] Verificando cambios en inducciones para: ${companyName}`, 'INFO');
  try {
    const rootPath = await getCompanyRootPath(companyName);
    if (!rootPath) {
      return { success: false, error: 'Empresa no encontrada' };
    }

    const recursosPath = path.join(rootPath, '1. Recursos');
    let targetPath = path.join(recursosPath, '1.1 Inducción y Reinducción');

    sendLog(`[MAIN] Buscando carpeta inducciones en: ${recursosPath}`, 'DEBUG');

    if (!fs.existsSync(targetPath)) {
      sendLog(`[MAIN] Ruta estándar no existe, buscando alternativas...`, 'DEBUG');
      if (fs.existsSync(recursosPath)) {
        const subs = await fsp.readdir(recursosPath);
        sendLog(`[MAIN] Subcarpetas encontradas: ${subs.join(', ')}`, 'DEBUG');
        
        // Normalizar nombres (quitar tildes) para comparación
        const normalize = (str) => str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        
        // PRIORIDAD 1: Buscar carpeta que contenga "induccion" o "reinduccion" (con o sin tildes)
        const indFolder = subs.find(s => {
          const norm = normalize(s);
          return norm.includes('induccion') || norm.includes('reinduccion');
        });
        
        // PRIORIDAD 2: Si no, buscar carpeta 1.1 o 1.2 que contenga "induccion"
        const indFolderNumeric = subs.find(s => {
          const norm = normalize(s);
          return (s.startsWith('1.1') || s.startsWith('1.2')) && norm.includes('induccion');
        });
        
        // PRIORIDAD 3: Si no, buscar cualquier carpeta 1.1
        const fallbackFolder = subs.find(s => s.includes('1.1') || normalize(s).includes('inducci'));
        
        const finalFolder = indFolder || indFolderNumeric || fallbackFolder;
        
        sendLog(`[MAIN] Carpeta de inducciones encontrada: ${finalFolder || 'NINGUNA'}`, 'DEBUG');
        if (finalFolder) targetPath = path.join(recursosPath, finalFolder);
      }
    }

    if (!fs.existsSync(targetPath)) {
      sendLog(`[MAIN] ERROR: No se encontró carpeta de inducciones. Ruta buscada: ${targetPath}`, 'ERROR');
      return { success: false, error: 'Carpeta de inducciones no encontrada' };
    }

    const files = await fsp.readdir(targetPath);
    sendLog(`[MAIN] Archivos en carpeta inducciones: ${files.join(', ')}`, 'DEBUG');
    
    // Buscar archivo Excel de inducciones con múltiples variaciones
    const excelFile = files.find(f => {
        if (!f.startsWith('~$') && (f.endsWith('.xlsx') || f.endsWith('.xls'))) {
            const lowerName = f.toLowerCase();
            // Buscar variaciones: inducción, induccion, inducciones, fo-046, 046
            return lowerName.includes('inducción') ||
                   lowerName.includes('Inducción') ||
                   lowerName.includes('Induccion') ||
                   lowerName.includes('induccion') || 
                   lowerName.includes('inducciones') ||
                   lowerName.includes('fo-046') || 
                   lowerName.includes('fo_046') ||
                   lowerName.includes('Registro');
        }
        return false;
    });
    
    sendLog(`[MAIN] Archivo Excel encontrado: ${excelFile || 'NINGUNO'}`, 'DEBUG');

    if (!excelFile) {
      return { success: false, error: 'Archivo Excel de inducciones no encontrado' };
    }

    const filePath = path.join(targetPath, excelFile);
    
    // Obtener estadísticas del archivo para detectar cambios
    const stats = await fsp.stat(filePath);
    const currentHash = `${stats.size}-${stats.mtimeMs}`;
    
    // Si no hay hash conocido, retornar solo información del archivo
    if (!lastKnownHash) {
      return { 
        success: true, 
        hasChanges: false, 
        currentHash,
        lastModified: stats.mtime,
        filePath 
      };
    }

    // Comparar hashes
    const hasChanges = currentHash !== lastKnownHash;
    
    if (!hasChanges) {
      return { 
        success: true, 
        hasChanges: false, 
        currentHash,
        lastModified: stats.mtime,
        filePath 
      };
    }

    // Si hay cambios, contar registros totales
    const wb = xlsx.readFile(filePath);
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rawData = xlsx.utils.sheet_to_json(ws, { header: 1 });
    
    let totalRecords = 0;
    for (let i = 1; i < rawData.length; i++) {
        const row = rawData[i];
        if (!row) continue;
        const empleado = row[6] ? String(row[6]).trim() : '';
        if (!empleado || empleado === 'Nombre del empleado' || empleado === '') continue;
        if (empleado.toLowerCase().includes('total inducciones')) break;
        
        // Saltar fila de encabezados (puede variar entre empresas)
        const lowerRow = row.join(' ').toLowerCase();
        if (lowerRow.includes('fecha de ingreso') || 
            lowerRow.includes('nombre completo') || 
            lowerRow.includes('cedula') || 
            lowerRow.includes('cargo') ||
            lowerRow.includes('fecha') && lowerRow.includes('empleado')) {
            continue;
        }
        
        totalRecords++;
    }

    return { 
      success: true, 
      hasChanges: true, 
      currentHash,
      lastModified: stats.mtime,
      filePath,
      totalRecords 
    };
  } catch (error) {
    sendLog(`[MAIN] Error en check-inducciones-changes: ${error.message}`, 'ERROR');
    return { success: false, error: error.message };
  }
});

// ============================================================================
// INDUCCIONES - Sincronizar desde Forms (Actualizar Excel + Recargar datos)
// ============================================================================
ipcMain.handle('sync-inducciones-from-forms', async (event, companyName) => {
  sendLog(`[MAIN] Sincronizando inducciones desde Forms para: ${companyName}`, 'INFO');
  try {
    const rootPath = await getCompanyRootPath(companyName);
    if (!rootPath) {
      return { success: false, error: 'Empresa no encontrada' };
    }

    const recursosPath = path.join(rootPath, '1. Recursos');
    let targetPath = path.join(recursosPath, '1.1 Inducción y Reinducción');

    sendLog(`[MAIN] Buscando carpeta inducciones en: ${recursosPath}`, 'DEBUG');

    if (!fs.existsSync(targetPath)) {
      sendLog(`[MAIN] Ruta estándar no existe, buscando alternativas...`, 'DEBUG');
      if (fs.existsSync(recursosPath)) {
        const subs = await fsp.readdir(recursosPath);
        sendLog(`[MAIN] Subcarpetas encontradas: ${subs.join(', ')}`, 'DEBUG');
        
        // Normalizar nombres (quitar tildes) para comparación
        const normalize = (str) => str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        
        // PRIORIDAD 1: Buscar carpeta que contenga "induccion" o "reinduccion" (con o sin tildes)
        const indFolder = subs.find(s => {
          const norm = normalize(s);
          return norm.includes('induccion') || norm.includes('reinduccion');
        });
        
        // PRIORIDAD 2: Si no, buscar carpeta 1.1 o 1.2 que contenga "induccion"
        const indFolderNumeric = subs.find(s => {
          const norm = normalize(s);
          return (s.startsWith('1.1') || s.startsWith('1.2')) && norm.includes('induccion');
        });
        
        // PRIORIDAD 3: Si no, buscar cualquier carpeta 1.1
        const fallbackFolder = subs.find(s => s.includes('1.1') || normalize(s).includes('inducci'));
        
        const finalFolder = indFolder || indFolderNumeric || fallbackFolder;
        
        sendLog(`[MAIN] Carpeta de inducciones encontrada: ${finalFolder || 'NINGUNA'}`, 'DEBUG');
        if (finalFolder) targetPath = path.join(recursosPath, finalFolder);
      }
    }

    if (!fs.existsSync(targetPath)) {
      sendLog(`[MAIN] ERROR: No se encontró carpeta de inducciones. Ruta buscada: ${targetPath}`, 'ERROR');
      return { success: false, error: 'Carpeta de inducciones no encontrada' };
    }

    const files = await fsp.readdir(targetPath);
    sendLog(`[MAIN] Archivos en carpeta inducciones: ${files.join(', ')}`, 'DEBUG');
    
    // Buscar archivo Excel de inducciones con múltiples variaciones
    const excelFile = files.find(f => {
        if (!f.startsWith('~$') && (f.endsWith('.xlsx') || f.endsWith('.xls'))) {
            const lowerName = f.toLowerCase();
            // Buscar variaciones: inducción, induccion, inducciones, fo-046, 046
            return lowerName.includes('inducción') ||
                   lowerName.includes('Inducción') ||
                   lowerName.includes('Induccion') ||
                   lowerName.includes('induccion') || 
                   lowerName.includes('inducciones') ||
                   lowerName.includes('fo-046') || 
                   lowerName.includes('fo_046') ||
                   lowerName.includes('Registro');
        }
        return false;
    });
    
    sendLog(`[MAIN] Archivo Excel encontrado: ${excelFile || 'NINGUNO'}`, 'DEBUG');

    if (!excelFile) {
      return { success: false, error: 'Archivo Excel de inducciones no encontrado' };
    }

    const filePath = path.join(targetPath, excelFile);
    
    // Paso 1: Actualizar Power Query
    sendLog(`[MAIN] Actualizando Power Query en: ${filePath}`, 'INFO');
    await refreshExcelPowerQuery(filePath);
    
    // Esperar un momento para asegurar que el archivo se guardó
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    // Paso 2: Leer datos actualizados
    const wb = xlsx.readFile(filePath);
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rawData = xlsx.utils.sheet_to_json(ws, { header: 1 });

    const inducciones = [];
    for (let i = 1; i < rawData.length; i++) {
        const row = rawData[i];
        if (!row) continue;

        const empleado = row[6] ? String(row[6]).trim() : '';
        if (!empleado || empleado === 'Nombre del empleado' || empleado === '') continue;
        if (empleado.toLowerCase().includes('total inducciones')) break;

        let fecha = row[3];
        if (typeof fecha === 'number') {
            const dateCode = xlsx.SSF.parse_date_code(fecha);
            fecha = `${dateCode.y}-${String(dateCode.m).padStart(2, '0')}-${String(dateCode.d).padStart(2, '0')}`;
        } else if (fecha instanceof Date) {
            fecha = fecha.toISOString().split('T')[0];
        }

        let rawScore = row[1];
        let numericScore = 0;
        if (typeof rawScore === 'number') {
          numericScore = rawScore;
        } else if (typeof rawScore === 'string') {
          const parsed = parseFloat(rawScore);
          numericScore = isNaN(parsed) ? 0 : parsed;
        }
        let status;
        const colC = row[2] ? row[2].toString().toLowerCase().trim() : '';
        if (colC.includes('aprob') && !colC.includes('reprob')) {
          status = 'approved';
        } else if (colC.includes('reprob')) {
          status = 'failed';
        } else {
          status = numericScore >= 20 ? 'approved' : 'failed';
        }
        inducciones.push({
          id: i,
          date: fecha || '',
          year: row[4] || '',
          name: empleado,
          idCard: row[7] || 'N/A',
          position: row[8] || 'N/A',
          gender: row[11] || '',
          score: numericScore,
          status: status
        });
      }

      // Obtener stats del archivo
    const stats = await fsp.stat(filePath);
    
	sendLog(`[MAIN] Sincronización completada: ${inducciones.length} registros`, 'INFO');

	const recursosCacheKey = `recursos_${companyName.toUpperCase()}`;
	statsMemoryCache.delete(recursosCacheKey);
	sendLog(`[CACHE] Invalidado: ${recursosCacheKey} tras sync inducciones`, 'INFO');

	return {
      success: true, 
      data: inducciones, 
      filePath,
      currentHash: `${stats.size}-${stats.mtimeMs}`,
      lastModified: stats.mtime,
      message: `Se sincronizaron ${inducciones.length} registros desde Google Forms`
    };
  } catch (error) {
    sendLog(`[MAIN] Error en sync-inducciones-from-forms: ${error.message}`, 'ERROR');
    return { success: false, error: error.message };
  }
});

ipcMain.on('restart_app', () => {
    log.info('[UPDATER] El usuario ha aceptado la actualización. Iniciando secuencia de reinicio...');

    // 1. Cerrar todas las ventanas abiertas para liberar recursos de UI/GPU
    const windows = BrowserWindow.getAllWindows();
    windows.forEach(win => {
        if (!win.isDestroyed()) {
            win.close();
        }
    });

    // 2. Limpiar procesos secundarios inmediatamente
    cleanupProcesses();

    // 🔄 RE-AUDIT-2026-09-10 (v0.1.196, P1-1) — Cerrar DB antes de quit
    // para que las transacciones en curso se persistan al main DB WAL.
    closeDatabaseSafely();

    // 3. Forzar el cierre de la aplicación para que el instalador pueda reemplazar archivos
    log.info('[UPDATER] Cerrando aplicación para instalación...', 'INFO');

    // IMPORTANTE: En Windows, quitAndInstall necesita que la app se cierre completamente
    // Los parámetros (true, true) significan:
    // - forceQuit: true  = Forzar el cierre de la aplicación
    // - autoInstall: true = Instalar automáticamente la actualización
    try {
        log.info('[UPDATER] Ejecutando autoUpdater.quitAndInstall(true, true)...', 'INFO');
        autoUpdater.quitAndInstall(true, true);
    } catch (err) {
        // 🔄 RE-AUDIT-2026-09-10 (v0.1.196, P0-3) — ANTES: solo hacía
        // app.quit() y se perdía el update. AHORA: intenta lanzar Update.exe
        // (Squirrel bootstrapper) manualmente como fallback. Si Update.exe
        // no existe, al menos app.quit() deja al user en versión vieja
        // (que SÍ funciona), no en "app cerrada sin instalar nada".
        log.error(`[UPDATER] Error en quitAndInstall: ${err.message}`, 'ERROR');
        log.info('[UPDATER] Intentando fallback: lanzar Update.exe manualmente...', 'WARN');

        // Buscar Update.exe en resources/update/ (Squirrel lo copia ahí)
        // En dev: __dirname/../Update.exe (raro)
        // En prod: process.resourcesPath/../Update.exe (junto al .exe)
        const updateExeCandidates = app.isPackaged
            ? [
                path.join(process.resourcesPath, '..', 'Update.exe'),
                path.join(path.dirname(process.execPath), 'Update.exe')
              ]
            : [path.join(__dirname, '..', 'Update.exe')];

        let updateExeFound = null;
        for (const candidate of updateExeCandidates) {
            if (fs.existsSync(candidate)) {
                updateExeFound = candidate;
                break;
            }
        }

        if (updateExeFound) {
            try {
                log.info(`[UPDATER] Lanzando Update.exe desde: ${updateExeFound}`, 'INFO');
                // --processStartAndWait le dice a Squirrel que arranque la app
                // nueva y espere a que termine antes de cerrar.
                const { execFile } = require('child_process');
                execFile(updateExeFound, ['--processStartAndWait', process.execPath], {
                    detached: true,
                    stdio: 'ignore'
                });
                log.info('[UPDATER] Update.exe lanzado en background', 'INFO');
            } catch (launchErr) {
                log.error(`[UPDATER] Lanzar Update.exe también falló: ${launchErr.message}`, 'ERROR');
            }
        } else {
            log.warn('[UPDATER] Update.exe no encontrado. El user quedará en versión vieja (no se aplicará el update).', 'WARN');
        }

        // Salir de la aplicación de todos modos (Update.exe ya está corriendo
        // en background si lo encontramos; si no, el user puede reabrir).
        app.quit();
    }
});

// --- FUNCIONES AUXILIARES INTERNAS PARA ESTADÍSTICAS ---

async function getCompanyRootPath(companyName) {
  try {
    const configData = await fsp.readFile(configPath, 'utf8').catch(() => '{}');
    const config = JSON.parse(configData);

    const normalized = companyName.toLowerCase().trim();
    const companyKey = Object.keys(config.companyPaths || {}).find(
      k => k.toLowerCase().trim() === normalized
    );

    if (!companyKey) return null;

    // Preferir la estructura mapeada si existe, sino la ruta raíz
    const companyConfig = config.companyPaths[companyKey];
    return companyConfig.root || companyConfig.ruta_base;
  } catch (e) {
    console.error('Error obteniendo ruta empresa:', e);
    return null;
  }
}

// ============================================================================
// FUNCIONES AUXILIARES PARA VERIFICACIÓN DE COPASST Y COMITÉ DE CONVIVENCIA
// ============================================================================

/**
 * Extrae el año más reciente desde nombres de archivos en una carpeta
 * @param {string} folderPath - Ruta de la carpeta a escanear
 * @param {string[]} filePatterns - Patrones de búsqueda (ej: ['ACTA DE CONSTITUCIÓN', 'ACTA DE ESCRUTINIO'])
 * @returns {number|null} - Año encontrado o null si no hay archivos
 */
function extractLatestYearFromFiles(folderPath, filePatterns) {
  try {
    if (!fs.existsSync(folderPath)) return null;
    
    const archivos = fs.readdirSync(folderPath);
    const years = [];
    
    for (const archivo of archivos) {
      const upperName = archivo.toUpperCase();
      // Verificar si coincide con algún patrón
      const matchesPattern = filePatterns.some(pattern => 
        upperName.includes(pattern.toUpperCase())
      );
      
      if (matchesPattern) {
        // Extraer año del nombre (ej: "ACTA 2022" o "CONSTITUCIÓN 2 .doc" -> 2022)
        const yearMatch = archivo.match(/(20\d{2}|202\d)/);
        if (yearMatch) {
          years.push(parseInt(yearMatch[1]));
        }
      }
    }
    
    return years.length > 0 ? Math.max(...years) : null;
  } catch (e) {
    console.error(`Error extrayendo año desde ${folderPath}:`, e.message);
    return null;
  }
}

/**
 * Extrae el mes desde un nombre de archivo de acta
 * @param {string} fileName - Nombre del archivo
 * @returns {string|null} - Nombre del mes en español o null
 */
function extractMonthFromFileName(fileName) {
  const months = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
  ];
  
  const upperName = fileName.toUpperCase();
  for (const month of months) {
    if (upperName.includes(month.toUpperCase())) {
      return month;
    }
  }
  return null;
}

/**
 * Obtiene las actas encontradas en una carpeta de año específico
 * @param {string} folderPath - Ruta de la carpeta (ej: COPASST 2025)
 * @returns {Array<{fileName: string, month: string}>} - Lista de actas con mes
 */
function getActasInYearFolder(folderPath) {
  const result = [];
  try {
    if (!fs.existsSync(folderPath)) return result;

    const archivos = fs.readdirSync(folderPath);
    for (const archivo of archivos) {
      if (archivo.startsWith('~$')) continue; // Saltar archivos temporales

      const month = extractMonthFromFileName(archivo);
      if (month) {
        result.push({ fileName: archivo, month: month });
      }
    }
  } catch (e) {
    console.error(`Error leyendo actas en ${folderPath}:`, e.message);
  }
  return result;
}

/**
 * Convierte nombre de mes a número (1-12)
 * @param {string} monthName - "Enero", "Febrero", etc.
 * @returns {number} - 1, 2, 3...12
 */
function monthToNumber(monthName) {
  const months = {
    'Enero': 1, 'Febrero': 2, 'Marzo': 3, 'Abril': 4,
    'Mayo': 5, 'Junio': 6, 'Julio': 7, 'Agosto': 8,
    'Septiembre': 9, 'Octubre': 10, 'Noviembre': 11, 'Diciembre': 12
  };
  return months[monthName] || 0;
}

/**
 * Convierte número de mes a nombre
 * @param {number} monthNumber - 1, 2, 3...12
 * @returns {string} - "Enero", "Febrero", etc.
 */
function numberToMonth(monthNumber) {
  const months = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
  ];
  return months[monthNumber - 1] || '';
}

/**
 * Obtiene actas con fecha de modificación para verificar registro real
 * @param {string} folderPath - Ruta de la carpeta (ej: COPASST 2025)
 * @returns {Array<{fileName: string, month: string, monthNumber: number, modified: Date}>}
 */
function getActasWithModificationDate(folderPath) {
  const result = [];
  try {
    if (!fs.existsSync(folderPath)) return result;

    const archivos = fs.readdirSync(folderPath);
    for (const archivo of archivos) {
      if (archivo.startsWith('~$')) continue; // Saltar archivos temporales

      const month = extractMonthFromFileName(archivo);
      if (month) {
        const filePath = path.join(folderPath, archivo);
        const stats = fs.statSync(filePath);
        result.push({
          fileName: archivo,
          month: month,
          monthNumber: monthToNumber(month),
          modified: stats.mtime
        });
      }
    }
  } catch (e) {
    console.error(`Error leyendo actas con fecha en ${folderPath}:`, e.message);
  }
  return result;
}

/**
 * Obtiene actas por nombre de archivo (sin considerar fecha de modificación)
 * @param {string} folderPath - Ruta de la carpeta (ej: COPASST 2025)
 * @returns {Array<{fileName: string, month: string, monthNumber: number}>}
 */
function getActasByFileName(folderPath) {
  const result = [];
  try {
    if (!fs.existsSync(folderPath)) return result;

    const archivos = fs.readdirSync(folderPath);
    for (const archivo of archivos) {
      if (archivo.startsWith('~$')) continue; // Saltar archivos temporales

      const month = extractMonthFromFileName(archivo);
      if (month) {
        result.push({
          fileName: archivo,
          month: month,
          monthNumber: monthToNumber(month)
        });
      }
    }
  } catch (e) {
    console.error(`Error leyendo actas por nombre en ${folderPath}:`, e.message);
  }
  return result;
}

/**
 * Verifica el período vigente de un comité (COPASST o Convivencia)
 * @param {string} constitucionPath - Ruta de la carpeta Constitución
 * @param {string} committeeName - Nombre para logs ('COPASST' o 'COMITÉ CONVIVENCIA')
 * @returns {{vigente: boolean, yearUltima: number|null, anosTranscurridos: number, porVencer: boolean}}
 */
function verifyCommitteePeriod(constitucionPath, committeeName) {
  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth() + 1; // 1-12

  // Buscar actas de elección/constitución más recientes
  const filePatterns = [
    'ACTA DE ESCRUTINIO',
    'ACTA DE VOTACION',
    'ACTA DE CONSTITUCIÓN',
    'ACTA DE CONSTITUCION'
  ];

  const latestYear = extractLatestYearFromFiles(constitucionPath, filePatterns);

  if (!latestYear) {
    return {
      vigente: false,
      yearUltima: null,
      anosTranscurridos: 999,
      porVencer: false,
      message: `No se encontró acta de elección/constitución de ${committeeName}`
    };
  }

  const endYear = latestYear + 2;  // El período termina en diciembre de endYear
  const endMonth = 12;  // Diciembre
  
  // Vigente si: año actual < endYear O (año actual == endYear Y mes <= diciembre)
  const vigente = (currentYear < endYear) || 
                  (currentYear === endYear && currentMonth <= endMonth);
  
  const anosTranscurridos = currentYear - latestYear;
  
  // Por vencer: alerta temprana cuando faltan 3 meses o menos para terminar el período
  const mesesRestantes = (endYear - currentYear) * 12 + (endMonth - currentMonth);
  const porVencer = mesesRestantes <= 3 && mesesRestantes > 0;

  return {
    vigente,
    yearUltima: latestYear,
    anosTranscurridos,
    porVencer,
    message: `Período ${latestYear}-${latestYear + 2}`
  };
}

/**
 * Verifica reuniones mensuales de COPASST usando nombre de archivo
 * @param {string} basePath - Ruta base (1.1.6 Conformación de Copasst)
 * @param {number} year - Año a verificar
 * @returns {{cumple: boolean, ultimoMes: string|null, ultimoMesNumero: number, mesesFaltantes: string[], message: string}}
 */
function verifyCOPASSTMeetings(basePath, year) {
  const currentDate = new Date();
  const currentMonth = currentDate.getMonth() + 1; // 1-12
  const currentYear = currentDate.getFullYear();

  // Buscar carpetas del año actual y año anterior
  const yearFolder = path.join(basePath, `COPASST ${year}`);
  const prevYearFolder = path.join(basePath, `COPASST ${year - 1}`);

  // Obtener actas por nombre de archivo (NO por fecha de modificación)
  const actasYear = getActasByFileName(yearFolder);
  const actasPrevYear = getActasByFileName(prevYearFolder);

  // Combinar todas las actas encontradas y ordenar por año y mes
  const allActas = [
    ...actasPrevYear.map(a => ({ ...a, year: year - 1 })),
    ...actasYear.map(a => ({ ...a, year: year }))
  ];

  // Ordenar por año y luego por mes (descendente para obtener el último primero)
  allActas.sort((a, b) => {
    if (a.year !== b.year) return b.year - a.year;
    return b.monthNumber - a.monthNumber;
  });

  // Obtener último mes registrado
  const ultimoActa = allActas[0];
  const ultimoMesRegistrado = ultimoActa?.monthNumber || 0;
  const ultimoMesNombre = ultimoActa?.month || null;
  const ultimoMesYear = ultimoActa?.year || year - 1;

  // Calcular meses faltantes desde el último registrado hasta el mes actual
  let mesesFaltantes = [];
  
  if (ultimoMesYear === year - 1) {
    // El último acta es del año anterior, faltan todos los meses de Enero hasta el mes actual
    for (let m = 1; m <= currentMonth; m++) {
      mesesFaltantes.push(numberToMonth(m));
    }
  } else {
    // El último acta es del año actual, faltan desde el mes siguiente hasta el mes actual
    for (let m = ultimoMesRegistrado + 1; m <= currentMonth; m++) {
      mesesFaltantes.push(numberToMonth(m));
    }
  }

  const cumple = mesesFaltantes.length === 0;

  return {
    cumple,
    ultimoMes: ultimoMesNombre,
    ultimoMesNumero: ultimoMesRegistrado,
    mesesFaltantes,
    message: cumple
      ? `Reuniones al día (última: ${ultimoMesNombre} ${ultimoMesYear})`
      : `Sin reunión desde ${ultimoMesNombre || 'Ninguna'} ${ultimoMesYear}`
  };
}

/**
 * Verifica reuniones mensuales del Comité de Convivencia usando nombre de archivo
 * @param {string} basePath - Ruta base (1.1.8 Conformación de Comite de Convivencia)
 * @param {number} year - Año a verificar
 * @returns {{cumple: boolean, ultimoMes: string|null, ultimoMesNumero: number, mesesFaltantes: string[], ultimoMesYear: number, message: string}}
 */
function verifyConvivenciaMeetings(basePath, year) {
  const currentDate = new Date();
  const currentMonth = currentDate.getMonth() + 1; // 1-12
  const currentYear = currentDate.getFullYear();

  // Buscar carpetas del año actual y año anterior
  const yearFolder = path.join(basePath, `CONVIVENCIA ${year}`);
  const prevYearFolder = path.join(basePath, `CONVIVENCIA ${year - 1}`);

  // Obtener actas por nombre de archivo (NO por fecha de modificación)
  const actasYear = getActasByFileName(yearFolder);
  const actasPrevYear = getActasByFileName(prevYearFolder);

  // Combinar todas las actas encontradas y ordenar por año y mes
  const allActas = [
    ...actasPrevYear.map(a => ({ ...a, year: year - 1 })),
    ...actasYear.map(a => ({ ...a, year: year }))
  ];

  // Ordenar por año y luego por mes (descendente para obtener el último primero)
  allActas.sort((a, b) => {
    if (a.year !== b.year) return b.year - a.year;
    return b.monthNumber - a.monthNumber;
  });

  // Obtener último mes registrado
  const ultimoActa = allActas[0];
  const ultimoMesRegistrado = ultimoActa?.monthNumber || 0;
  const ultimoMesNombre = ultimoActa?.month || null;
  const ultimoMesYear = ultimoActa?.year || year - 1;

  // Calcular meses faltantes desde el último registrado hasta el mes actual
  let mesesFaltantes = [];
  
  if (ultimoMesYear === year - 1) {
    // El último acta es del año anterior, faltan todos los meses de Enero hasta el mes actual
    for (let m = 1; m <= currentMonth; m++) {
      mesesFaltantes.push(numberToMonth(m));
    }
  } else {
    // El último acta es del año actual, faltan desde el mes siguiente hasta el mes actual
    for (let m = ultimoMesRegistrado + 1; m <= currentMonth; m++) {
      mesesFaltantes.push(numberToMonth(m));
    }
  }

  const cumple = mesesFaltantes.length === 0;

  return {
    cumple,
    ultimoMes: ultimoMesNombre,
    ultimoMesNumero: ultimoMesRegistrado,
    mesesFaltantes,
    ultimoMesYear,
    message: cumple
      ? `Reuniones al día (última: ${ultimoMesNombre} ${ultimoMesYear})`
      : `Sin reunión desde ${ultimoMesNombre || 'Ninguna'} ${ultimoMesYear}`
  };
}

async function calculateCapacitacionesStats(basePath) {
  const stats = {
    totalCapacitaciones: 0,
    programadas: 0,
    realizadas: 0,
    porcentajeCumplimiento: 0,
    mensual: {
        programadas: new Array(12).fill(0),
        realizadas: new Array(12).fill(0)
    }
  };
  try {
    if (!basePath) return stats;

    const recursosPath = path.join(basePath, '1. Recursos');

    // Búsqueda prioritaria de la carpeta "1.2.1"
    let targetPath = path.join(recursosPath, '1.2.1 Programa de capacitación Anual');

    if (!fs.existsSync(targetPath)) {
        if (fs.existsSync(recursosPath)) {
            const subs = await fsp.readdir(recursosPath);
            // Intentar encontrar carpeta que empiece por 1.2.1 o contenga capacitación
            let capFolder = subs.find(s => s.startsWith('1.2.1') && s.toLowerCase().includes('capacita'));
            if (!capFolder) {
                capFolder = subs.find(s => (s.includes('1.2') || s.includes('Capacita')) && !s.startsWith('.'));
            }
            if (capFolder) targetPath = path.join(recursosPath, capFolder);
        }
    }

    if (!fs.existsSync(targetPath)) return stats;

    const files = await fsp.readdir(targetPath);
    // Buscar archivo cronograma (ACT-FO-005 o similar) de forma insensible a mayúsculas
    const excelFile = files.find(f =>
        (f.toLowerCase().includes('act-fo-005') || f.toLowerCase().includes('cronograma')) &&
        !f.startsWith('~$') &&
        (f.endsWith('.xlsx') || f.endsWith('.xls'))
    );

    if (!excelFile) {
        sendLog(`[WARN] No se encontró archivo de cronograma (ACT-FO-005) en: ${targetPath}`, 'WARN');
        return stats;
    }

    const workbook = xlsx.readFile(path.join(targetPath, excelFile));
    const currentYear = new Date().getFullYear();

    // Buscar hoja del año actual, preferiblemente con "Matriz Cap."
    let sheetName = workbook.SheetNames.find(s =>
        s.toLowerCase().includes('matriz cap') && s.includes(currentYear.toString())
    );

    // Fallback: buscar solo por año
    if (!sheetName) {
        sheetName = workbook.SheetNames.find(s => s.includes(currentYear.toString()));
    }
    // Fallback final: primera hoja
    if (!sheetName) sheetName = workbook.SheetNames[0];

    sendLog(`[INFO] Calculando stats desde archivo: ${excelFile}, Hoja: ${sheetName}`, 'INFO');

    const worksheet = workbook.Sheets[sheetName];
    const data = xlsx.utils.sheet_to_json(worksheet, { header: 1 });

    // Empezar en fila 6 (índice 5) igual que el viewer
    let startIndex = 5;

    for (let i = startIndex; i < data.length; i++) {
        const row = data[i];
        if (!Array.isArray(row) || row.length < 2) continue;

        // Columna B (1): Nombre
        const nombre = row[1];
        if (!nombre || typeof nombre !== 'string' || nombre.includes('Nombre de la capacitación')) continue;
        if (nombre.toLowerCase().trim() === 'total') break;

        stats.totalCapacitaciones++;
        stats.programadas++;

        // Columna D (3): Fecha
        let monthIndex = -1;
        const fechaVal = row[3];
        if (fechaVal) {
            if (typeof fechaVal === 'number') {
                const dateCode = xlsx.SSF.parse_date_code(fechaVal);
                monthIndex = dateCode.m - 1;
            } else if (fechaVal instanceof Date) {
                monthIndex = fechaVal.getMonth();
            } else if (typeof fechaVal === 'string') {
                const parts = fechaVal.split(/[-/]/);
                if (parts.length >= 2) {
                    // Asumir formato dd/mm/yyyy o yyyy-mm-dd
                    const p1 = parseInt(parts[1]);
                    if (p1 >= 1 && p1 <= 12) monthIndex = p1 - 1;
                }
            }
        }

        if (monthIndex >= 0 && monthIndex < 12) {
            stats.mensual.programadas[monthIndex]++;
        }

        // Columna I (8): Estado
        // Verificar específicamente la columna de estado para mayor precisión
        const estadoVal = row[8];
        let isRealizada = false;

        if (estadoVal && typeof estadoVal === 'string') {
            const estadoStr = estadoVal.toLowerCase();
            isRealizada = estadoStr.includes('ejecutado') || estadoStr.includes('realizado') || estadoStr.includes('completado');
        } else {
            // Fallback: Si no hay estado explícito, buscar en la fila pero con cuidado
            // (Deshabilitado para coincidir con la precisión del viewer, pero se puede reactivar si es necesario)
            // const rowStr = JSON.stringify(row).toLowerCase();
            // isRealizada = rowStr.includes('ejecutado') || ...
        }

        if (isRealizada) {
            stats.realizadas++;
            if (monthIndex >= 0 && monthIndex < 12) {
                stats.mensual.realizadas[monthIndex]++;
            }
        }
    }

    if (stats.programadas > 0) {
        stats.porcentajeCumplimiento = Math.round((stats.realizadas / stats.programadas) * 100);
    }

  } catch (e) {
    sendLog(`Error calculando capacitaciones: ${e.message}`, 'WARN');
  }
  return stats;
}

async function calculateInduccionesStats(basePath, companyName) {
  const currentYear = new Date().getFullYear();
  const stats = {
    totalTrabajadores: 0,        // ← NUEVO: Total de trabajadores de la empresa
    totalInducciones: 0,         // Inducciones detectadas en Excel
    completadas: 0,              // Inducciones completadas (año actual)
    pendientes: 0,               // ← CAMBIA: Ahora es employees - completadas
    porcentajeCompletado: 0,     // ← CAMBIA: (completadas / employees) * 100
    mensual: new Array(12).fill(0),
    mensualApproved: new Array(12).fill(0),
    ultimoMesRegistrado: null // ← NUEVO: Último mes con inducción completada
  };
  try {
    // ========================================================================
    // 1. LEER NÚMERO DE TRABAJADORES DESDE CONFIG
    // ========================================================================
    if (companyName) {
      try {
        const configData = await fsp.readFile(configPath, 'utf8').catch(() => '{}');
        const config = JSON.parse(configData);
        const employees = config.companyPaths?.[companyName]?.stats?.employees || 0;
        stats.totalTrabajadores = employees;
        sendLog(`[DEBUG] calculateInduccionesStats - ${companyName}: ${employees} trabajadores`, 'DEBUG');
      } catch (configError) {
        sendLog(`[WARN] Error leyendo config para ${companyName}: ${configError.message}`, 'WARN');
      }
    }

  if (!basePath) return stats;

  const recursosPath = path.join(basePath, '1. Recursos');
  let targetPath = path.join(recursosPath, '1.1 Inducción y Reinducción');

  if (!fs.existsSync(targetPath)) {
    sendLog(`[INDUCCIONES-STATS] Ruta estándar no existe, buscando alternativas...`, 'DEBUG');
    if (fs.existsSync(recursosPath)) {
      const subs = await fsp.readdir(recursosPath);
      sendLog(`[INDUCCIONES-STATS] Subcarpetas en Recursos: ${subs.join(', ')}`, 'DEBUG');

      const normalize = (str) => str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const indFolder = subs.find(s => {
        const norm = normalize(s);
        return norm.includes('induccion') || norm.includes('reinduccion');
      });
      const indFolderNumeric = subs.find(s => {
        const norm = normalize(s);
        return (s.startsWith('1.1') || s.startsWith('1.2')) && norm.includes('induccion');
      });
      const fallbackFolder = subs.find(s => s.includes('1.1') || normalize(s).includes('inducci'));
      const finalFolder = indFolder || indFolderNumeric || fallbackFolder;

      sendLog(`[INDUCCIONES-STATS] Carpeta encontrada: ${finalFolder || 'NINGUNA'}`, 'DEBUG');
      if (finalFolder) targetPath = path.join(recursosPath, finalFolder);
    }
  }

  if (!fs.existsSync(targetPath)) {
    sendLog(`[INDUCCIONES-STATS] No se encontró carpeta de inducciones. Ruta buscada: ${targetPath}`, 'WARN');
    return stats;
  }

  const files = await fsp.readdir(targetPath);
  sendLog(`[INDUCCIONES-STATS] Archivos en carpeta: ${files.join(', ')}`, 'DEBUG');

  const excelFiles = files.filter(f => {
    if (!f.startsWith('~$') && (f.endsWith('.xlsx') || f.endsWith('.xls'))) {
      const lowerName = f.toLowerCase();
      return lowerName.includes('inducción') ||
             lowerName.includes('induccion') ||
             lowerName.includes('inducciones') ||
             lowerName.includes('fo-046') ||
             lowerName.includes('fo_046') ||
             lowerName.includes('046') ||
             lowerName.includes('registro');
    }
    return false;
  });

  sendLog(`[INDUCCIONES-STATS] Archivos Excel coincidentes: ${excelFiles.join(', ') || 'NINGUNO'}`, 'DEBUG');

    // Track del último mes registrado
    let ultimoMesIndex = -1;
    let ultimoMesRegistrado = null;

    for (const file of excelFiles) {
        try {
            const wb = xlsx.readFile(path.join(targetPath, file));
            const ws = wb.Sheets[wb.SheetNames[0]];
            const data = xlsx.utils.sheet_to_json(ws, { header: 1 });

            // Según backup, los datos reales empiezan en la fila 2 (índice 1)
            for (let i = 1; i < data.length; i++) {
                const row = data[i];
                if (!row) continue;

                // Empleado en Col G (6)
                const empleado = row[6] ? String(row[6]).trim() : '';
                if (!empleado || empleado.toLowerCase().includes('total')) break;

                // Fecha en Col D (3)
                let rowDate = null;
                const fechaVal = row[3];

                if (fechaVal) {
                    if (typeof fechaVal === 'number') {
                        const dateCode = xlsx.SSF.parse_date_code(fechaVal);
                        rowDate = new Date(dateCode.y, dateCode.m - 1, dateCode.d);
                    } else {
                        const parsed = new Date(fechaVal);
                        if (!isNaN(parsed.getTime())) rowDate = parsed;
                    }
                }

                // Año en Col E (4) como respaldo
                const yearVal = row[4] ? parseInt(row[4]) : null;

      // Contar si es del año actual
      if ((rowDate && rowDate.getFullYear() === currentYear) || yearVal === currentYear) {
        stats.totalInducciones++;
        stats.completadas++;
        if (rowDate) stats.mensual[rowDate.getMonth()]++;

        // Determinar si es aprobada (misma lógica que get-inducciones-data)
        let isApproved = false;
        const rawScore = row[1];
        let numericScore = 0;
        if (typeof rawScore === 'number') {
          numericScore = rawScore;
        } else if (typeof rawScore === 'string') {
          const p = parseFloat(rawScore);
          numericScore = isNaN(p) ? 0 : p;
        }
        const colC = row[2] ? row[2].toString().toLowerCase().trim() : '';
        if (colC.includes('aprob') && !colC.includes('reprob')) {
          isApproved = true;
        } else if (colC.includes('reprob')) {
          isApproved = false;
        } else {
          isApproved = numericScore >= 20;
        }
        if (isApproved && rowDate) stats.mensualApproved[rowDate.getMonth()]++;

        // Track del último mes encontrado (considerando año + mes)
                    if (rowDate) {
                        const monthIndex = rowDate.getMonth();
                        const fileYear = rowDate.getFullYear();
                        const fechaInduccion = new Date(fileYear, monthIndex);
                        
                        // Comparar con la última fecha registrada
                        if (!ultimoMesRegistrado || fechaInduccion > ultimoMesRegistrado.date) {
                            const mesCorto = rowDate.toLocaleString('es-ES', { month: 'short' }); // "feb", "mar", etc.
                            ultimoMesRegistrado = {
                                date: fechaInduccion,
                                display: `${mesCorto} ${fileYear}`
                            };
                        }
                    }
                }
            }
        } catch (err) { continue; }
    }

    // Asignar último mes registrado
    stats.ultimoMesRegistrado = ultimoMesRegistrado ? ultimoMesRegistrado.display : null;

  // ========================================================================
  // 2. CALCULAR PENDIENTES Y PORCENTAJE REAL BASADO EN TRABAJADORES
  // ========================================================================

  // Calcular pendientes: trabajadores que NO han recibido inducción
    stats.pendientes = Math.max(0, stats.totalTrabajadores - stats.completadas);

    // Calcular porcentaje REAL: (completadas / totalTrabajadores) * 100
    if (stats.totalTrabajadores > 0) {
        stats.porcentajeCompletado = Math.round((stats.completadas / stats.totalTrabajadores) * 100);
    } else {
        // Fallback: si no hay empleados configurados, usar lógica antigua
        stats.porcentajeCompletado = stats.totalInducciones > 0 ? 100 : 0;
    }

    sendLog(`[INDUCCIONES-STATS] Completadas: ${stats.completadas}, Pendientes: ${stats.pendientes}, Porcentaje: ${stats.porcentajeCompletado}%, Último: ${stats.ultimoMesRegistrado || 'N/A'}, Mensual: [${stats.mensual.join(',')}], Approved: [${stats.mensualApproved.join(',')}]`, 'INFO');

  } catch (e) {
    sendLog(`Error calculando inducciones: ${e.message}`, 'WARN');
  }
  return stats;
}

async function calculateEppsStats(basePath) {
  const stats = { totalEPPs: 0, entregados: 0, pendientes: 0, stockActual: 0 };
  try {
    if (!basePath) return stats;

    const recursosPath = path.join(basePath, '1. Recursos');
    let targetPath = path.join(recursosPath, '1.3 EPP'); // O nombre similar

    if (!fs.existsSync(targetPath)) {
       if (fs.existsSync(recursosPath)) {
            const subs = await fsp.readdir(recursosPath);
            const eppFolder = subs.find(s => s.includes('1.3') || s.toLowerCase().includes('epp'));
            if (eppFolder) targetPath = path.join(recursosPath, eppFolder);
        }
    }

    if (!fs.existsSync(targetPath)) return stats;

    const files = await fsp.readdir(targetPath);
    const matrizFile = files.find(f => (f.includes('Matriz') || f.includes('Entrega')) && !f.startsWith('~$') && f.endsWith('.xlsx'));

    if (matrizFile) {
        const wb = xlsx.readFile(path.join(targetPath, matrizFile));
        const ws = wb.Sheets[wb.SheetNames[0]];
        const data = xlsx.utils.sheet_to_json(ws, { header: 1 });

        for (let i = 5; i < data.length; i++) {
            const row = data[i];
            if (row && row[1]) { // Si hay item
                stats.totalEPPs++;
                stats.entregados++; // Simplificación
            }
        }
        stats.stockActual = stats.totalEPPs; // Simplificación
    }

  } catch (e) {
    sendLog(`Error calculando EPPs: ${e.message}`, 'WARN');
  }
  return stats;
}

/**
 * Calcula estadísticas de Actas de Reunión COPASST
 * Similar a calculateAfiliacionStats - Detecta actas del mes en curso
 * @param {string} basePath - Ruta raíz de la empresa
 * @param {number} currentYear - Año actual
 * @returns {Promise<Object>} Stats de actas COPASST
 */
async function calculateCopasstStats(basePath, currentYear) {
  const currentMonth = new Date().getMonth(); // 0-11
  const monthNames = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
                      'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const currentMonthName = monthNames[currentMonth];

  const stats = {
    totalActas: 0,
    actaMesEnCurso: false,
    ultimoMesRegistrado: null,
    actasAnio: 0,
    estado: 'ok', // 'ok', 'warning', 'danger'
    alertas: []
  };

  try {
    if (!basePath) return stats;

    const recursosPath = path.join(basePath, '1. Recursos');
    const copasstPath = path.join(recursosPath, '1.1.6 Conformación de Copasst');

    if (!fs.existsSync(copasstPath)) {
      sendLog(`[COPASST] Carpeta no encontrada: ${copasstPath}`, 'WARN');
      return stats;
    }

    // Buscar carpetas de años (COPASST 2024, COPASST 2025, etc.)
    const yearFolders = await fsp.readdir(copasstPath);
    let allActas = [];
    let ultimaFechaRegistro = null; // { date: Date, display: "dic 2024" }

    for (const folder of yearFolders) {
      if (!folder.startsWith('COPASST')) continue;

      const folderPath = path.join(copasstPath, folder);
      if (!fs.statSync(folderPath).isDirectory()) continue;

      // Extraer año del nombre de la carpeta
      const yearMatch = folder.match(/(\d{4})/);
      if (!yearMatch) continue;

      const folderYear = parseInt(yearMatch[1]);
      const files = await fsp.readdir(folderPath);

      // Buscar archivos de actas (Excel)
      const actasFiles = files.filter(f =>
        !f.startsWith('~$') &&
        f.endsWith('.xlsx') &&
        f.toLowerCase().includes('acta') &&
        f.toLowerCase().includes('copasst')
      );

      sendLog(`[COPASST] Carpeta ${folder}: ${actasFiles.length} actas encontradas`, 'INFO');

      for (const file of actasFiles) {
        const fileName = file.toLowerCase();
        sendLog(`[COPASST] Analizando archivo: ${file}`, 'DEBUG');

        // Buscar patrones de mes en el nombre del archivo
        const monthMatch = fileName.match(/(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)/);
        if (monthMatch) {
          const mesEncontrado = monthMatch[1];
          const monthIndex = monthNames.indexOf(mesEncontrado);

          sendLog(`[COPASST] Archivo: ${file}, Mes encontrado: ${mesEncontrado}`, 'DEBUG');

          allActas.push({
            year: folderYear,
            month: mesEncontrado,
            monthNumber: monthIndex + 1,
            file: file
          });

          // Verificar si es el mes en curso
          if (mesEncontrado === currentMonthName && folderYear === currentYear) {
            stats.actaMesEnCurso = true;
            sendLog(`[COPASST] ✅ Acta del mes en curso encontrada: ${file}`, 'INFO');
          }

          // Track del último mes encontrado (considerando año + mes)
          const fechaActa = new Date(folderYear, monthIndex);
          if (!ultimaFechaRegistro || fechaActa > ultimaFechaRegistro.date) {
            const mesCorto = mesEncontrado.substring(0, 3); // "dic", "feb", etc.
            stats.ultimoMesRegistrado = `${mesCorto} ${folderYear}`;
            ultimaFechaRegistro = { date: fechaActa, display: stats.ultimoMesRegistrado };
          }
        }
      }
    }

    stats.totalActas = allActas.length;
    sendLog(`[COPASST] Total actas encontradas: ${allActas.length}`, 'INFO');

    // Actas del año actual
    const actasCurrentYear = allActas.filter(a => a.year === currentYear);
    stats.actasAnio = actasCurrentYear.length;

    // Determinar estado y alertas
    if (!stats.actaMesEnCurso) {
      stats.estado = 'danger';
      const alerta = `No se encontró acta de ${currentMonthName} ${currentYear}`;
      stats.alertas.push(alerta);
      sendLog(`[COPASST] ⚠️ ALERTA: ${alerta}`, 'WARN');

      if (stats.ultimoMesRegistrado) {
        const alertaExtra = `Última acta registrada: ${stats.ultimoMesRegistrado}`;
        stats.alertas.push(alertaExtra);
        sendLog(`[COPASST] ℹ️ Info: ${alertaExtra}`, 'INFO');
      }
    } else {
      sendLog(`[COPASST] ✅ Actas COPASST al día`, 'INFO');
    }

    sendLog(`[COPASST] Acta mes en curso (${currentMonthName}): ${stats.actaMesEnCurso ? 'Sí' : 'No'}`, 'INFO');
    sendLog(`[COPASST] Último mes registrado: ${stats.ultimoMesRegistrado || 'N/A'}`, 'INFO');

  } catch (e) {
    sendLog(`[COPASST] Error: ${e.message}`, 'ERROR');
  }

  return stats;
}

/**
 * Calcula estadísticas de Actas de Reunión Comité de Convivencia
 * Similar a calculateCopasstStats - Detecta actas del mes en curso
 * @param {string} basePath - Ruta raíz de la empresa
 * @param {number} currentYear - Año actual
 * @returns {Promise<Object>} Stats de actas Comité de Convivencia
 */
async function calculateConvivenciaStats(basePath, currentYear) {
  const currentMonth = new Date().getMonth(); // 0-11
  const monthNames = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
                      'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const currentMonthName = monthNames[currentMonth];

  const stats = {
    totalActas: 0,
    actaMesEnCurso: false,
    ultimoMesRegistrado: null,
    actasAnio: 0,
    estado: 'ok', // 'ok', 'warning', 'danger'
    alertas: []
  };

  try {
    if (!basePath) return stats;

    const recursosPath = path.join(basePath, '1. Recursos');
    
    // Buscar ambas variaciones del nombre de la carpeta
    const convivenciaPath1 = path.join(recursosPath, '1.1.8 Comité de Convivencia');
    const convivenciaPath2 = path.join(recursosPath, '1.1.8 Conformación de Comite de Convivencia');
    const convivenciaPath = fs.existsSync(convivenciaPath1) ? convivenciaPath1 : convivenciaPath2;

    if (!fs.existsSync(convivenciaPath)) {
      sendLog(`[COMITÉ CONVIVENCIA] Carpeta no encontrada: ${convivenciaPath}`, 'WARN');
      return stats;
    }

    // Buscar carpetas de años (CONVIVENCIA 2024, CONVIVENCIA 2025, etc.)
    const yearFolders = await fsp.readdir(convivenciaPath);
    let allActas = [];
    let ultimaFechaRegistro = null; // { date: Date, display: "dic 2024" }

    for (const folder of yearFolders) {
      if (!folder.startsWith('CONVIVENCIA')) continue;

      const folderPath = path.join(convivenciaPath, folder);
      if (!fs.statSync(folderPath).isDirectory()) continue;

      // Extraer año del nombre de la carpeta
      const yearMatch = folder.match(/(\d{4})/);
      if (!yearMatch) continue;

      const folderYear = parseInt(yearMatch[1]);
      const files = await fsp.readdir(folderPath);

      // Buscar archivos de actas (Excel o PDF)
      const actasFiles = files.filter(f =>
        !f.startsWith('~$') &&
        (f.endsWith('.xlsx') || f.endsWith('.xls') || f.endsWith('.pdf')) &&
        f.toLowerCase().includes('acta')
      );

      sendLog(`[COMITÉ CONVIVENCIA] Carpeta ${folder}: ${actasFiles.length} actas encontradas`, 'INFO');

      for (const file of actasFiles) {
        const fileName = file.toLowerCase();
        sendLog(`[COMITÉ CONVIVENCIA] Analizando archivo: ${file}`, 'DEBUG');

        // Buscar patrones de mes en el nombre del archivo
        const monthMatch = fileName.match(/(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)/);
        if (monthMatch) {
          const mesEncontrado = monthMatch[1];
          const monthIndex = monthNames.indexOf(mesEncontrado);

          sendLog(`[COMITÉ CONVIVENCIA] Archivo: ${file}, Mes encontrado: ${mesEncontrado}`, 'DEBUG');

          allActas.push({
            year: folderYear,
            month: mesEncontrado,
            monthNumber: monthIndex + 1,
            file: file
          });

          // Verificar si es el mes en curso
          if (mesEncontrado === currentMonthName && folderYear === currentYear) {
            stats.actaMesEnCurso = true;
            sendLog(`[COMITÉ CONVIVENCIA] ✅ Acta del mes en curso encontrada: ${file}`, 'INFO');
          }

          // Track del último mes encontrado (considerando año + mes)
          const fechaActa = new Date(folderYear, monthIndex);
          if (!ultimaFechaRegistro || fechaActa > ultimaFechaRegistro.date) {
            const mesCorto = mesEncontrado.substring(0, 3); // "dic", "feb", etc.
            stats.ultimoMesRegistrado = `${mesCorto} ${folderYear}`;
            ultimaFechaRegistro = { date: fechaActa, display: stats.ultimoMesRegistrado };
          }
        }
      }
    }

    stats.totalActas = allActas.length;
    sendLog(`[COMITÉ CONVIVENCIA] Total actas encontradas: ${allActas.length}`, 'INFO');

    // Actas del año actual
    const actasCurrentYear = allActas.filter(a => a.year === currentYear);
    stats.actasAnio = actasCurrentYear.length;

    // Determinar estado y alertas
    if (!stats.actaMesEnCurso) {
      stats.estado = 'danger';
      const alerta = `No se encontró acta de ${currentMonthName} ${currentYear}`;
      stats.alertas.push(alerta);
      sendLog(`[COMITÉ CONVIVENCIA] ⚠️ ALERTA: ${alerta}`, 'WARN');

      if (stats.ultimoMesRegistrado) {
        const alertaExtra = `Última acta registrada: ${stats.ultimoMesRegistrado}`;
        stats.alertas.push(alertaExtra);
        sendLog(`[COMITÉ CONVIVENCIA] ℹ️ Info: ${alertaExtra}`, 'INFO');
      }
    } else {
      sendLog(`[COMITÉ CONVIVENCIA] ✅ Actas Comité de Convivencia al día`, 'INFO');
    }

    sendLog(`[COMITÉ CONVIVENCIA] Acta mes en curso (${currentMonthName}): ${stats.actaMesEnCurso ? 'Sí' : 'No'}`, 'INFO');
    sendLog(`[COMITÉ CONVIVENCIA] Último mes registrado: ${stats.ultimoMesRegistrado || 'N/A'}`, 'INFO');

  } catch (e) {
    sendLog(`[COMITÉ CONVIVENCIA] Error: ${e.message}`, 'ERROR');
  }

  return stats;
}

/**
 * Calcula estadísticas de Afiliación al SSSI
 * Verifica si existe planilla de afiliación del mes en curso
 * @param {string} basePath - Ruta raíz de la empresa
 * @param {string} companyName - Nombre de la empresa
 * @returns {Promise<Object>} Stats de afiliación
 */
async function calculateAfiliacionStats(basePath, companyName) {
  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth(); // 0-11
  const monthNames = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
                      'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const currentMonthName = monthNames[currentMonth];

  const stats = {
    totalPlanillas: 0,
    planillaMesEnCurso: false,
    planillasAnio: 0,       // ← NUEVO: Planillas del año actual
    ultimoMesRegistrado: null,
    estado: 'ok', // 'ok', 'warning', 'danger'
    alertas: []
  };

  try {
    if (!basePath) return stats;

    const recursosPath = path.join(basePath, '1. Recursos');
    const targetPath = path.join(recursosPath, '1.1.4 Afiliación al SSSI');

    if (!fs.existsSync(targetPath)) {
      sendLog(`[Afiliación] Carpeta no encontrada: ${targetPath}`, 'WARN');
      return stats;
    }

    // Buscar archivos de planillas (PDF o Excel)
    const files = await fsp.readdir(targetPath);
    const planillas = files.filter(f =>
      !f.startsWith('~$') &&
      (f.endsWith('.pdf') || f.endsWith('.xlsx') || f.endsWith('.xls')) &&
      f.toLowerCase().includes('planilla')
    );

    stats.totalPlanillas = planillas.length;
    sendLog(`[Afiliación] Total planillas encontradas: ${planillas.length}`, 'INFO');

    // Verificar si existe planilla del mes en curso
    let planillaEncontrada = false;
    let ultimaFechaRegistro = null; // { date: Date, display: "dic 2024" }
    let planillasCurrentYear = 0;

    planillas.forEach(f => {
      const fileName = f.toLowerCase();
      sendLog(`[Afiliación] Analizando archivo: ${f}`, 'DEBUG');

      // Buscar patrones de mes en el nombre del archivo
      const monthMatch = fileName.match(/(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)/);
      if (monthMatch) {
        const mesEncontrado = monthMatch[1];
        const monthIndex = monthNames.indexOf(mesEncontrado);

        sendLog(`[Afiliación] Archivo: ${f}, Mes encontrado: ${mesEncontrado}`, 'DEBUG');

        // Verificar si es el mes en curso
        if (mesEncontrado === currentMonthName) {
          planillaEncontrada = true;
          sendLog(`[Afiliación] ✅ Planilla del mes en curso encontrada: ${f}`, 'INFO');
        }

        // Track del último mes encontrado (considerando año + mes)
        // Extraer año del nombre del archivo o usar año actual por defecto
        const yearMatch = f.match(/(20\d{2})/);
        const fileYear = yearMatch ? parseInt(yearMatch[1]) : currentYear;
        
        const fechaPlanilla = new Date(fileYear, monthIndex);
        if (!ultimaFechaRegistro || fechaPlanilla > ultimaFechaRegistro.date) {
          const mesCorto = mesEncontrado.substring(0, 3); // "dic", "feb", etc.
          stats.ultimoMesRegistrado = `${mesCorto} ${fileYear}`;
          ultimaFechaRegistro = { date: fechaPlanilla, display: stats.ultimoMesRegistrado };
        }

        // Contar planillas del año actual
        if (fileYear === currentYear) {
          planillasCurrentYear++;
        }
      }
    });

    stats.planillaMesEnCurso = planillaEncontrada;
    stats.planillasAnio = planillasCurrentYear; // ← NUEVO: Planillas del año actual

    sendLog(`[Afiliación] Planilla mes en curso (${currentMonthName}): ${planillaEncontrada ? 'Sí' : 'No'}`, 'INFO');
    sendLog(`[Afiliación] Último mes registrado: ${stats.ultimoMesRegistrado || 'N/A'}`, 'INFO');
    sendLog(`[Afiliación] Planillas año ${currentYear}: ${planillasCurrentYear}`, 'INFO');

    // Determinar estado y alertas
    if (!planillaEncontrada) {
      stats.estado = 'danger';
      const alerta = `No se encontró planilla de ${currentMonthName} ${currentYear}`;
      stats.alertas.push(alerta);
      sendLog(`[Afiliación] ⚠️ ALERTA: ${alerta}`, 'WARN');

      if (stats.ultimoMesRegistrado) {
        const alertaExtra = `Última planilla registrada: ${stats.ultimoMesRegistrado}`;
        stats.alertas.push(alertaExtra);
        sendLog(`[Afiliación] ℹ️ Info: ${alertaExtra}`, 'INFO');
      }
    } else {
      sendLog(`[Afiliación] ✅ Afiliación al día`, 'INFO');
    }

  } catch (error) {
    sendLog(`[Afiliación] Error: ${error.message}`, 'ERROR');
  }

  return stats;
}

/**
 * Calcula estadísticas del Presupuesto
 * @param {string} basePath - Ruta raíz de la empresa
 * @param {string} companyName - Nombre de la empresa
 * @returns {Promise<Object>} Stats de presupuesto
 */
/**
 * 📦824 (2026-09-29) — Calcula las estadísticas de presupuesto desde la BD.
 *
 * Devuelve EXACTAMENTE el mismo shape que la rama de Excel de
 * calculatePresupuestoStats, para poder ser drop-in en los dos llamadores.
 * Devuelve null si no hay presupuesto en BD (y entonces el caller cae al Excel).
 *
 * Por qué el shape tiene que ser idéntico: los dos llamadores hacen
 * `stats.alertas`, `stats.estado`, `stats.totalAsignado`, etc. Un shape
 * distinto rompe el dashboard en silencio (NaN en pantalla, no un error).
 */
async function _presupuestoStatsDesdeBd(companyName, anio) {
  if (typeof db === 'undefined' || !db || !companyName) return null;
  const year = anio || new Date().getFullYear();

  const stats = {
    totalAsignado: 0,
    totalEjecutado: 0,
    porcentajeEjecucion: 0,
    saldoDisponible: 0,
    estado: 'ok', // 'ok', 'warning', 'danger'
    alertas: [],
    ejecucionMensual: {
      programada: new Array(12).fill(0),
      ejecutada: new Array(12).fill(0)
    },
    mesesConSobreEjecucion: [],
    desviacionSignificativa: false,
    // 📦824 — para que el dashboard sepa de dónde salieron las cifras.
    origen: 'BD'
  };

  try {
    // La empresa se resuelve por nombre (lo que traen los llamadores) contra
    // companies; la BD guarda company_key en los presupuestos.
    const comp = db.prepare(
      'SELECT company_key FROM companies WHERE display_name = ? OR company_key = ? LIMIT 1'
    ).get(companyName, companyName);
    if (!comp) return null;

    const pres = db.prepare(
      'SELECT id, anio, nombre FROM presupuestos WHERE empresa_id = ? AND anio = ? LIMIT 1'
    ).get(comp.company_key, year);
    if (!pres) return null;

    const filas = db.prepare(
      'SELECT v.mes AS mes, v.asignado AS asignado, v.ejecutado AS ejecutado, ' +
      '       p.asignado_anual AS asignado_anual ' +
      'FROM presupuesto_valores_mensuales v ' +
      'JOIN presupuesto_partidas p ON p.id = v.partida_id ' +
      'WHERE p.presupuesto_id = ? AND p.activo = 1 AND v.anio = ? ' +
      'ORDER BY v.mes'
    ).all(pres.id, year);

    if (!filas || filas.length === 0) return null;

    // 📦824 — El presupuesto TOTAL es la columna D de cada partida
    // (`asignado_anual`), no la suma de los 12 meses. El ACT-FO-043 no trae
    // presupuesto por mes, así que los meses son un reparto derivado: sumarlos
    // daba 9.999.999,999999998 en vez de 10.000.000 y el % de ejecución del
    // módulo salía descuadrado.
    for (const f of filas) {
      const asignado = Number(f.asignado) || 0;
      const ejecutado = Number(f.ejecutado) || 0;
      const m = (Number(f.mes) || 1) - 1;
      if (m >= 0 && m < 12) {
        stats.ejecucionMensual.programada[m] += asignado;
        stats.ejecucionMensual.ejecutada[m] += ejecutado;
      }
    }

    // Total anual: una vez por partida, desde la columna D.
    const totales = db.prepare(
      'SELECT COALESCE(SUM(asignado_anual),0) AS a, COALESCE(SUM(ejecutado_acumulado),0) AS e ' +
      'FROM presupuesto_partidas WHERE presupuesto_id = ? AND activo = 1'
    ).get(pres.id);
    stats.totalAsignado = Number(totales && totales.a) || 0;
    stats.totalEjecutado = Number(totales && totales.e) || 0;

    // 📦824 — Sobre-ejecución: se evalúa UNA vez por mes contra lo programado
    // ese mes. Antes se evaluaba dentro del bucle de filas, así que un mes con
    // 5 partidas sobre-ejecutadas se contaba 5 veces y la alerta decía "5 mes(es)"
    // cuando había un solo mes.
    for (let m = 0; m < 12; m++) {
      const prog = stats.ejecucionMensual.programada[m] || 0;
      const eje = stats.ejecucionMensual.ejecutada[m] || 0;
      if (prog > 0 && eje > prog * 1.1) stats.mesesConSobreEjecucion.push(m + 1);
    }

    stats.saldoDisponible = stats.totalAsignado - stats.totalEjecutado;
    stats.porcentajeEjecucion = stats.totalAsignado > 0
      ? Math.round((stats.totalEjecutado / stats.totalAsignado) * 100)
      : 0;
    stats.desviacionSignificativa = Math.abs(stats.porcentajeEjecucion - 60) > 20;

    if (stats.porcentajeEjecucion > 100) {
      stats.estado = 'danger';
      stats.alertas.push('Presupuesto sobre-ejecutado');
    } else if (stats.porcentajeEjecucion > 90) {
      stats.estado = 'warning';
      stats.alertas.push('Presupuesto cerca del límite');
    }
    if (stats.mesesConSobreEjecucion.length > 0) {
      stats.alertas.push('Sobre-ejecución en ' + stats.mesesConSobreEjecucion.length + ' mes(es)');
    }

    return stats;
  } catch (e) {
    sendLog('[Presupuesto] Error leyendo stats desde BD: ' + e.message, 'ERROR');
    return null;   // cae al Excel en vez de romper el dashboard
  }
}

async function calculatePresupuestoStats(basePath, companyName) {
  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth(); // 0-11
  
  const stats = {
    totalAsignado: 0,
    totalEjecutado: 0,
    porcentajeEjecucion: 0,
    saldoDisponible: 0,
    estado: 'ok', // 'ok', 'warning', 'danger'
    alertas: [],
    ejecucionMensual: {
      programada: new Array(12).fill(0),
      ejecutada: new Array(12).fill(0)
    },
    mesesConSobreEjecucion: [],
    desviacionSignificativa: false
  };

  // ========================================================================
  // 📦824 (2026-09-29) — La BD es la fuente de verdad. El Excel es respaldo.
  //
  // Esta función era la ÚLTIMA lectora del Excel: el módulo de gestión leía de
  // la BD y el dashboard seguía leyendo el .xlsx del disco. Con los dos
  // desalineados (el Excel declara el doble en su fila TOTAL AÑO), el dashboard
  // y la pantalla de gestión mostraban cifras distintas para lo mismo.
  //
  // Ahora se calcula desde la BD cuando hay un presupuesto importado, y solo
  // se cae al Excel si no hay nada. El shape de retorno es IDÉNTICO al del
  // parser de Excel de abajo, para que los dos llamadores (dashboard:3211 y
  // recursos-home:7539) no se enteren del cambio de fuente.
  // ========================================================================
  const statsBd = await _presupuestoStatsDesdeBd(companyName, currentYear);
  if (statsBd) {
    sendLog('[Presupuesto] Stats desde BD · ' + Math.round(statsBd.totalAsignado).toLocaleString('es-CO') +
      ' asignado / ' + Math.round(statsBd.totalEjecutado).toLocaleString('es-CO') + ' ejecutado', 'INFO');
    return statsBd;
  }
  sendLog('[Presupuesto] Sin presupuesto en BD para ' + companyName + ' ' + currentYear + ' — se lee el Excel', 'WARN');

  try {
    if (!basePath) return stats;

    const recursosPath = path.join(basePath, '1. Recursos');
    
    // Buscar carpeta de Presupuesto en múltiples ubicaciones posibles
    let targetPath = null;
    const possiblePaths = [
      '1.4 Presupuesto',
      '1.1.3 Asignación de Recursos',
      '1.1.3 Asignacion de Recursos',
      '1.3 Presupuesto',
      'Presupuesto',
      'Asignación de Recursos',
      'Asignacion de Recursos'
    ];
    
    if (fs.existsSync(recursosPath)) {
      const subs = await fsp.readdir(recursosPath);
      
      // Intentar encontrar alguna de las carpetas conocidas
      for (const possiblePath of possiblePaths) {
        const found = subs.find(s => 
          s.includes(possiblePath.split(' ')[0]) && // Coincide por el código numérico o primera palabra
          (s.toLowerCase().includes('presupuesto') || 
           s.toLowerCase().includes('asignacion') ||
           s.toLowerCase().includes('asignación') ||
           s.toLowerCase().includes('recursos'))
        );
        if (found) {
          targetPath = path.join(recursosPath, found);
          sendLog(`[Presupuesto] Carpeta encontrada: ${found}`, 'INFO');
          break;
        }
      }
      
      // Si no se encontró por nombre exacto, buscar cualquier carpeta que contenga "presupuesto" o "asignacion"
      if (!targetPath) {
        const budgetFolder = subs.find(s => 
          s.toLowerCase().includes('presupuesto') || 
          s.toLowerCase().includes('asignacion') ||
          s.toLowerCase().includes('asignación')
        );
        if (budgetFolder) {
          targetPath = path.join(recursosPath, budgetFolder);
          sendLog(`[Presupuesto] Carpeta encontrada por búsqueda flexible: ${budgetFolder}`, 'INFO');
        }
      }
    }

    if (!targetPath || !fs.existsSync(targetPath)) {
      sendLog(`[Presupuesto] Carpeta no encontrada. Rutas intentadas: ${possiblePaths.join(', ')}`, 'WARN');
      return stats;
    }

    // Buscar archivo Excel del año actual con búsqueda flexible
    const files = await fsp.readdir(targetPath);
    
    // Estrategia 1: Buscar archivo con el año actual
    let budgetFile = files.find(f => 
      !f.startsWith('~$') && 
      (f.endsWith('.xlsx') || f.endsWith('.xls')) &&
      f.includes(currentYear.toString())
    );
    
    // Estrategia 2: Si no hay del año actual, buscar el más reciente
    if (!budgetFile) {
      const yearPattern = /(20\d{2})/g;
      const filesWithYear = files
        .filter(f => !f.startsWith('~$') && (f.endsWith('.xlsx') || f.endsWith('.xls')))
        .map(f => {
          const match = f.match(yearPattern);
          return { file: f, year: match ? parseInt(match[match.length - 1]) : 0 };
        })
        .filter(f => f.year > 0)
        .sort((a, b) => b.year - a.year);
      
      if (filesWithYear.length > 0) {
        budgetFile = filesWithYear[0].file;
        sendLog(`[Presupuesto] Usando archivo del año ${filesWithYear[0].year} (más reciente)`, 'INFO');
      }
    }
    
    // Estrategia 3: Tomar cualquier Excel que contenga "presupuesto" o "ACT-FO-043"
    if (!budgetFile) {
      budgetFile = files.find(f => 
        !f.startsWith('~$') && 
        (f.endsWith('.xlsx') || f.endsWith('.xls')) &&
        (f.toLowerCase().includes('presupuesto') || f.includes('ACT-FO-043'))
      );
    }

    if (!budgetFile) {
      sendLog(`[Presupuesto] No se encontró archivo de presupuesto en: ${targetPath}`, 'WARN');
      return stats;
    }

    sendLog(`[Presupuesto] Leyendo archivo: ${budgetFile}`, 'INFO');

    // Leer Excel
    const workbook = xlsx.readFile(path.join(targetPath, budgetFile));
    
    // Buscar la hoja "PRESUPUESTO" o similar (igual que readPresupuestoData)
    let sheetName = workbook.SheetNames.find(s => 
      s.toUpperCase().includes('PRESUPUESTO') || s.toUpperCase().includes('PRESUP')
    );
    if (!sheetName) {
      sheetName = workbook.SheetNames[0]; // Fallback a primera hoja
    }
    sendLog(`[Presupuesto] Hoja seleccionada: ${sheetName}`, 'INFO');
    
    const worksheet = workbook.Sheets[sheetName];

    if (!worksheet) return stats;

    // Convertir a JSON
    const data = xlsx.utils.sheet_to_json(worksheet, { header: 1 });

    // Función para parsear valores monetarios (igual que recursos-home.js)
    const parseMoney = (value) => {
      if (!value) return 0;
      if (typeof value === 'number') return value;
      if (typeof value === 'object' && value.value !== undefined) return value.value;
      if (typeof value === 'string') {
        const clean = value.toString().replace(/\$/g, '').replace(/\s/g, '').replace(/\./g, '').replace(/,/g, '.');
        return parseFloat(clean) || 0;
      }
      return 0;
    };

    // ESTRATEGIA: Sumar TODAS las filas individuales (igual que calculateBudgetSummary en recursos-home.js)
    // NO usar la fila "TOTAL AÑO" porque puede estar desactualizada
    let totalAsignado = 0;
    let totalEjecutado = 0;
    const ejecucionMensual = new Array(12).fill(0);
    const months = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    let filasProcesadas = 0;

    sendLog(`[Presupuesto] Iniciando procesamiento de ${data.length} filas`, 'INFO');

    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      if (!row || row.length < 2) continue;

      const firstCell = row[0]?.toString() || '';
      const detalleCell = row[2]?.toString() || '';

      // Saltar filas de encabezado (contienen 'ITEM' o '#')
      if (firstCell.toUpperCase().includes('ITEM') ||
          firstCell === '#') {
        continue;
      }

      // Detectar fila 'TOTAL AÑO' en la columna de detalle para detener la lectura
      // Esto alinea la lógica con readPresupuestoData
      if (detalleCell.toUpperCase().includes('TOTAL')) {
        sendLog(`[Presupuesto] Detectada fila TOTAL en fila ${i}, deteniendo lectura`, 'INFO');
        break;
      }

      // Columna D (índice 3) = Asignación, Columna E (índice 4) = Ejecutado acumulado
      const asignacion = parseMoney(row[3]);
      const ejecutado = parseMoney(row[4]);

      if (asignacion > 0 || ejecutado > 0) {
        totalAsignado += asignacion;
        totalEjecutado += ejecutado;
        filasProcesadas++;

        // Log detallado de cada fila válida
        const detalle = row[2] || 'Sin detalle';
        sendLog(`[Presupuesto] Fila ${i}: "${detalle.substring(0, 50)}..." - Asignado: $${(asignacion/1000000).toFixed(2)}M, Ejecutado: $${(ejecutado/1000000).toFixed(2)}M`, 'INFO');

        // Sumar ejecución mensual (columnas de meses)
        months.forEach((m, idx) => {
          const monthVal = parseMoney(row[idx + 6]);
          if (monthVal > 0) {
            ejecucionMensual[idx] += monthVal;
          }
        });
      }
    }

    sendLog(`[Presupuesto] Filas procesadas: ${filasProcesadas}`, 'INFO');
    sendLog(`[Presupuesto] TOTAL ASIGNADO: $${(totalAsignado/1000000).toFixed(2)}M ($${totalAsignado.toLocaleString()})`, 'INFO');
    sendLog(`[Presupuesto] TOTAL EJECUTADO: $${(totalEjecutado/1000000).toFixed(2)}M ($${totalEjecutado.toLocaleString()})`, 'INFO');

    // Asignar stats
    stats.totalAsignado = totalAsignado;
    stats.totalEjecutado = totalEjecutado;

    if (stats.totalAsignado > 0) {
      stats.porcentajeEjecucion = Math.round((stats.totalEjecutado / stats.totalAsignado) * 100);
      stats.saldoDisponible = stats.totalAsignado - stats.totalEjecutado;
      
      sendLog(`[Presupuesto] PORCENTAJE EJECUCIÓN: ${stats.porcentajeEjecucion}%`, 'INFO');
      sendLog(`[Presupuesto] SALDO DISPONIBLE: $${(stats.saldoDisponible/1000000).toFixed(2)}M ($${stats.saldoDisponible.toLocaleString()})`, 'INFO');
    }

    // Calcular ejecución acumulada para desviación
    const cumulativeExecution = [];
    let cumE = 0;
    for (let i = 0; i < 12; i++) {
      cumE += ejecucionMensual[i];
      stats.ejecucionMensual.ejecutada[i] = cumE;
    }

    if (totalAsignado > 0) {
      // Determinar estado según ejecución
      if (stats.porcentajeEjecucion > 100) {
        stats.estado = 'danger';
        stats.alertas.push('Sobre-ejecución presupuestal');
      } else if (stats.porcentajeEjecucion < 50 && currentMonth >= 5) {
        // Sub-ejecución crítica después de junio
        stats.estado = 'warning';
        stats.alertas.push(`Sub-ejecución crítica (${stats.porcentajeEjecucion}%)`);
      } else if (stats.porcentajeEjecucion < 20) {
        // Alerta temprana de baja ejecución (cualquier mes)
        stats.alertas.push(`Baja ejecución temprana (${stats.porcentajeEjecucion}%)`);
      }

      // Detectar sobre-ejecución mensual
      const monthNames = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
                          'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
      const promedioMensual = totalAsignado / 12;
      
      for (let m = 0; m < 12; m++) {
        if (ejecucionMensual[m] > promedioMensual * 1.2) {
          stats.mesesConSobreEjecucion.push(monthNames[m]);
        }
      }

      // Calcular desviación significativa
      const totalEjecutadoHastaFecha = stats.ejecucionMensual.ejecutada
        .slice(0, currentMonth + 1)
        .reduce((sum, val) => sum + val, 0);
      const esperadoHastaFecha = promedioMensual * (currentMonth + 1);

      if (esperadoHastaFecha > 0) {
        const desviacion = Math.abs(totalEjecutadoHastaFecha - esperadoHastaFecha) / esperadoHastaFecha;
        if (desviacion > 0.3) { // 30% de desviación
          stats.desviacionSignificativa = true;
          stats.alertas.push('Desviación significativa vs esperado');
        }
      }
    }

    sendLog(`[Presupuesto] Stats calculados: ${JSON.stringify(stats)}`, 'DEBUG');

  } catch (error) {
    sendLog(`[Presupuesto] Error: ${error.message}`, 'ERROR');
  }

  return stats;
}

// --- API Estadísticas de Recursos (Optimizado con Caché) ---
ipcMain.handle('get-recursos-stats', async (event, companyName) => {
  try {
    const rootPath = await getCompanyRootPath(companyName);
    if (!rootPath) return { success: true, stats: null };

		const cacheKey = `recursos_${companyName.toUpperCase()}`;

        const recursosPath = path.join(rootPath, '1. Recursos');
        let induccionesFolderPath = null;
        let copasstFolderPath = null;
        let copasstYearFolderPath = null;
        let convivenciaFolderPath = null;
        if (fs.existsSync(recursosPath)) {
            try {
                const subs = fs.readdirSync(recursosPath);
                const normalize = (str) => str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
                const indFolder = subs.find(s => {
                    const norm = normalize(s);
                    return norm.includes('induccion') || norm.includes('reinduccion');
                });
                if (indFolder) induccionesFolderPath = path.join(recursosPath, indFolder);
            } catch (e) {
                sendLog(`[CACHE] Error detectando carpeta inducciones para fingerprint: ${e.message}`, 'WARN');
            }
            try {
                const subs = fs.readdirSync(recursosPath);
                const normalize = (str) => str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
                const copFolder = subs.find(s => {
                    const norm = normalize(s);
                    return norm.includes('1.1.6') && norm.includes('copasst');
                });
                if (copFolder) {
                    copasstFolderPath = path.join(recursosPath, copFolder);
                    const currentYear = new Date().getFullYear();
                    const yearCandidate = path.join(copasstFolderPath, `COPASST ${currentYear}`);
                    if (fs.existsSync(yearCandidate)) {
                        copasstYearFolderPath = yearCandidate;
                    }
                }
                const cvFolder = subs.find(s => {
                    const norm = normalize(s);
                    return (norm.includes('1.1.8') && norm.includes('convivencia'));
                });
                if (cvFolder) convivenciaFolderPath = path.join(recursosPath, cvFolder);
            } catch (e) {
                sendLog(`[CACHE] Error detectando carpetas COPASST/Convivencia para fingerprint: ${e.message}`, 'WARN');
            }
        }

        const deps = [
            recursosPath,
            induccionesFolderPath,
            copasstFolderPath,
            copasstYearFolderPath,
            convivenciaFolderPath,
            path.join(app.getPath('userData'), 'config.json')
        ].filter(Boolean);

    const stats = await getCachedStats(cacheKey, deps, async () => {
        sendLog(`[MAIN] Recalculando estadísticas de recursos para: ${companyName}`, 'INFO');
        const currentYear = new Date().getFullYear();
        const [capacitaciones, inducciones, epps, copasst, convivencia, afiliacion] = await Promise.all([
            calculateCapacitacionesStats(rootPath),
            calculateInduccionesStats(rootPath, companyName),
            calculateEppsStats(rootPath),
            calculateCopasstStats(rootPath, currentYear),
            calculateConvivenciaStats(rootPath, currentYear),
            calculateAfiliacionStats(rootPath, companyName)
        ]);

        return {
          inducciones,
          capacitaciones,
          epps,
          copasst,
          comite_convivencia: convivencia,
          afiliacion
        };
    });

    return { success: true, stats };
  } catch (error) {
    sendLog(`[MAIN] Error crítico en estadísticas de recursos: ${error.message}`, 'ERROR');
    return { success: false, error: error.message };
  }
});

// --- API Estadísticas de Gestión Integral ---
ipcMain.handle('get-gestion-integral-stats', async (event, companyName) => {
  try {
    sendLog(`[MAIN] Obteniendo estadísticas de Gestión Integral para: ${companyName}`, 'INFO');

    const rootPath = await getCompanyRootPath(companyName);

    if (!rootPath) {
        sendLog(`[MAIN] No se encontró ruta raíz para ${companyName}. Retornando ceros.`, 'WARN');
        return {
            success: true,
            stats: {
                politica: { actualizada: false, fecha: null, estado: 'No disponible' },
                objetivos: { total: 0, cumplidos: 0, porcentaje: 0 },
                plan_trabajo: { tareas_pendientes: 0, tareas_realizadas: 0, total: 0 },
                rendicion_cuentas: { actas_realizadas: 0, proxima_fecha: null },
                evaluacion_inicial: {
                    disponible: false,
                    combinado: { cumplimiento: 0, hallazgosCriticos: 0, hallazgosParciales: 0, hallazgosCumplidos: 0, totalHallazgos: 0 },
                    ministerio: { disponible: false, cumplimiento: 0, hallazgosCriticos: 0, hallazgosParciales: 0, hallazgosCumplidos: 0, totalHallazgos: 0, ultimoInforme: null },
                    arl: { disponible: false, cumplimiento: 0, hallazgosCriticos: 0, hallazgosParciales: 0, hallazgosCumplidos: 0, totalHallazgos: 0, ultimoInforme: null }
                }
            }
        };
    }

    const currentYear = new Date().getFullYear();

    // Calcular estadísticas en paralelo (incluyendo evaluación inicial)
    const [politica, objetivos, plan_trabajo, rendicion, evaluacion_inicial, principiosAutoResultados, cambios] = await Promise.all([
        calculatePoliticaStats(rootPath),
        calculateObjetivosStats(rootPath, companyName),
        calculatePlanTrabajoStats(rootPath, currentYear),
        calculateRendicionCuentasStats(rootPath),
        calculateEvaluacionInicialStats(rootPath),
        calculatePrincipiosAutoResultados(rootPath, companyName),
        calculateCambioStats(companyName)
    ]);

    const stats = {
        politica,
        objetivos,
        plan_trabajo,
        rendicion_cuentas: rendicion,
        evaluacion_inicial,
        principiosAutoResultados,
        cambios
    };

    sendLog(`[MAIN] Estadísticas Gestión Integral calculadas: ${JSON.stringify(stats)}`, 'DEBUG');
    return { success: true, stats };

  } catch (error) {
    sendLog(`[MAIN] Error crítico en estadísticas de Gestión Integral: ${error.message}`, 'ERROR');
    return { success: false, error: error.message };
  }
});

/**
 * Calcular estadísticas de Política SST
 */
async function calculatePoliticaStats(basePath) {
  const stats = {
    actualizada: false,
    fecha: null,
    estado: 'No disponible',
    documento_encontrado: false
  };

  try {
    // Intentar múltiples nombres de carpeta (priorizar nombre corto)
    const posiblesNombres = [
        '2. Gestión Integral',        // Nombre corto (primero)
        '2. Gestion Integral',        // Sin tilde
        '2. Gestión Integral del SG-SST'  // Nombre completo
    ];

    let gestionIntegralPath = null;
    for (const nombre of posiblesNombres) {
        const pathIntento = path.join(basePath, nombre);
        if (fs.existsSync(pathIntento)) {
            gestionIntegralPath = pathIntento;
            break;
        }
    }

    if (!gestionIntegralPath) {
        return stats;
    }

    const politicaPath = path.join(gestionIntegralPath, '2.1 Política SST');
    const politicaPathAlt = path.join(gestionIntegralPath, '2.1 Politica SST');

    const rutaFinal = fs.existsSync(politicaPath) ? politicaPath : politicaPathAlt;

    if (!fs.existsSync(rutaFinal)) {
        return stats;
    }

    const files = await fsp.readdir(rutaFinal);
    const politicaFiles = files.filter(f =>
        f.toLowerCase().includes('politica') && (f.endsWith('.pdf') || f.endsWith('.docx') || f.endsWith('.xlsx'))
    );

    if (politicaFiles.length > 0) {
        stats.documento_encontrado = true;
        stats.estado = 'Disponible';

        // Obtener fecha del archivo más reciente
        const filePath = path.join(rutaFinal, politicaFiles[0]);
        const fileStats = await fsp.stat(filePath);
        stats.fecha = fileStats.mtime;
        stats.actualizada = (Date.now() - fileStats.mtime.getTime()) < (365 * 24 * 60 * 60 * 1000); // Menos de 1 año

        if (stats.actualizada) {
            stats.estado = 'Actualizada';
        } else {
            stats.estado = 'Por actualizar';
        }
    }
  } catch (error) {
    sendLog(`[MAIN] Error calculando política stats: ${error.message}`, 'WARN');
  }

  return stats;
}

/**
 * 📦561 — Helpers para A1: parsear meta y valor de los indicadores
 * cuando el porcentajeReal no está disponible (manual ni auto).
 * Permite reflejar el cumplimiento real comparando el valor numérico
 * contra la meta textual del Excel de objetivos.
 */

// Parsear meta tipo "<1", "0", "<5", "<50", "0%", "<=10", ">=0.5"
// Retorna { operador, valor } o null si no se puede parsear.
function parseMetaIndicador(metaStr) {
  if (metaStr === null || metaStr === undefined) return null;
  var s = String(metaStr).trim();
  if (s === '') return null;

  // Quitar "%" final si está
  s = s.replace(/%$/, '').trim();

  var match;
  if ((match = s.match(/^<=\s*([-+]?\d*\.?\d+)$/))) {
    return { operador: 'lte', valor: parseFloat(match[1]) };
  }
  if ((match = s.match(/^>=\s*([-+]?\d*\.?\d+)$/))) {
    return { operador: 'gte', valor: parseFloat(match[1]) };
  }
  if ((match = s.match(/^<\s*([-+]?\d*\.?\d+)$/))) {
    return { operador: 'lt', valor: parseFloat(match[1]) };
  }
  if ((match = s.match(/^>\s*([-+]?\d*\.?\d+)$/))) {
    return { operador: 'gt', valor: parseFloat(match[1]) };
  }
  if ((match = s.match(/^=\s*([-+]?\d*\.?\d+)$/))) {
    return { operador: 'eq', valor: parseFloat(match[1]) };
  }
  if ((match = s.match(/^([-+]?\d*\.?\d+)$/))) {
    // Sin operador = igualdad exacta
    return { operador: 'eq', valor: parseFloat(match[1]) };
  }
  return null;
}

// Parsear valor tipo "0.0421", "222.2222", "0.00%", "0.00 por 100.000 trabajadores",
// "1 mortales / 2 AT en 2026", "Tasa ausentismo promedio: 0.00%".
// Retorna número o null si no se puede parsear.
function parseValorIndicador(valorStr) {
  if (valorStr === null || valorStr === undefined) return null;
  var s = String(valorStr).trim();
  if (s === '' || s === 'NaN' || s === 'Infinity' || s === '-Infinity') return null;

  // Buscar el primer número con signo opcional y decimales.
  // Soporta formatos: "0.0421", "0.00%", "0.00 por 100.000", "1.5 AT", "-3.2"
  var match = s.match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  var num = parseFloat(match[0]);
  if (isNaN(num)) return null;
  return num;
}

// Evaluar cumplimiento de un valor numérico contra una meta textual.
// Retorna { cumple, porcentajeReal }.
//   - "cumple": true si el valor satisface la meta
//   - "porcentajeReal": 0-100 (escala inversa para metas con "<")
function evaluarCumplimientoPorMeta(valorNum, metaStr) {
  if (typeof valorNum !== 'number' || isNaN(valorNum)) {
    return { cumple: false, porcentajeReal: 0, razon: 'valor no numérico' };
  }
  var meta = parseMetaIndicador(metaStr);
  if (!meta) {
    return { cumple: false, porcentajeReal: 0, razon: 'meta no parseable' };
  }

  // lt: meta dice "el valor debe ser MENOR a X" (ej: IF < 1)
  //   - Si valor < X: cumple. Escala inversa: 0 → 100%, X → 70% (umbral), >X → 0%
  //   - Si valor === X: límite. Devuelve 70% (justo en el umbral).
  //   - Si valor > X: no cumple.
  if (meta.operador === 'lt') {
    if (meta.valor === 0) {
      // Meta "<0" no tiene sentido; tratar como igualdad
      var eqC = valorNum === 0;
      return { cumple: eqC, porcentajeReal: eqC ? 100 : 0 };
    }
    if (valorNum <= meta.valor) {
      // Escala inversa: mientras más bajo mejor
      // valor=0 → 100%, valor=meta → 70%
      var ratio = 1 - (valorNum / meta.valor);
      var pct = Math.round(ratio * 100);
      // Asegurar que valor=meta da 0% (no 70, ya que está justo en el límite)
      // y que valores por debajo de meta dan entre 70% y 100%
      if (valorNum === meta.valor) {
        return { cumple: true, porcentajeReal: 0 }; // Justo en meta, no cuenta como cumplimiento
      }
      // Mapear: valor=0 → 100, valor=meta → 0
      return { cumple: true, porcentajeReal: Math.max(0, Math.min(100, pct)) };
    }
    return { cumple: false, porcentajeReal: 0 };
  }

  // lte: menor o igual
  if (meta.operador === 'lte') {
    var okLte = valorNum <= meta.valor;
    return { cumple: okLte, porcentajeReal: okLte ? 100 : 0 };
  }

  // gt: mayor
  if (meta.operador === 'gt') {
    var okGt = valorNum > meta.valor;
    return { cumple: okGt, porcentajeReal: okGt ? 100 : 0 };
  }

  // gte: mayor o igual
  if (meta.operador === 'gte') {
    var okGte = valorNum >= meta.valor;
    return { cumple: okGte, porcentajeReal: okGte ? 100 : 0 };
  }

  // eq: igualdad exacta
  if (meta.operador === 'eq') {
    var okEq = valorNum === meta.valor;
    return { cumple: okEq, porcentajeReal: okEq ? 100 : 0 };
  }

  return { cumple: false, porcentajeReal: 0, razon: 'operador desconocido' };
}

/**
 * Calcular estadísticas de Objetivos SST
 * 📦560 — Reescrito: usa resultados manuales (JSON) + auto-resultados por keyword,
 * en vez de buscar la palabra "cumplido" en una columna. Misma estructura de retorno
 * (más `nombre` en cada principio) para compatibilidad con el widget del home.
 *
 * 📦561 — A1: fallback cuando no hay porcentajeReal: parsear el valor del resultado
 * (texto como "IF promedio: 0.0421") y compararlo con la meta del Excel (como "<1")
 * usando los helpers parseValorIndicador/parseMetaIndicador/evaluarCumplimientoPorMeta.
 */
async function calculateObjetivosStats(basePath, companyName) {
  const UMBRAL_CUMPLIMIENTO = 70; // >= 70% se considera cumplido

  // Keywords para auto-detectar principio (mismo set que objetivos-sst-viewer.js)
  // 📦562 — Ampliadas con 'incidencia', 'prevalencia', 'ifa', 'incapacidad'
  // para que el match encuentre los autoKeys correspondientes en calculateAutoResultados.
  const KEYWORD_MAP = {
    1: ['accidente', 'lesion', 'lesión', 'incidente', 'enfermedad laboral',
        'accidentalidad', 'mortalidad', 'ausentismo', 'peligro', 'riesgo',
        'severidad', 'mortal', 'eventos con les', 'frecuencia de ac',
        'incidencia', 'prevalencia', 'ifa', 'incapacidad'],
    2: ['legal', 'ley ', 'normativa', 'requisito legal', 'cumplimiento legal',
        'matriz legal', 'reglamento', 'decreto', 'resolución', 'otros requisitos',
        'cumplir con los requisitos'],
    3: ['cliente', 'satisfacc', 'queja', 'reclamo', 'encuesta', 'calidad total',
        'expectativa', 'lograr la satisf', 'servicio al'],
    4: ['presupuesto', 'recurso', 'capacitac', 'competen', 'mejora continua',
        'acciones correctiva', 'acciones preventiva', 'cronograma',
        'ambientes de trabajo', 'ambiente sano', 'correctiva', 'preventiva', 'sano y seguro']
  };

  const stats = {
    total: 0,
    cumplidos: 0,
    porcentaje: 0,
    porPrincipio: {
      1: { nombre: 'Prevención', total: 0, cumplidos: 0, porcentaje: 0 },
      2: { nombre: 'Requisitos Legales', total: 0, cumplidos: 0, porcentaje: 0 },
      3: { nombre: 'Satisfacción Cliente', total: 0, cumplidos: 0, porcentaje: 0 },
      4: { nombre: 'Recursos y Mejora', total: 0, cumplidos: 0, porcentaje: 0 }
    }
  };

  // Helper: auto-detectar principio por keywords en el texto
  function autoDetectPrinciple(text) {
    var lower = (text || '').toLowerCase();
    var scores = { 1: 0, 2: 0, 3: 0, 4: 0 };
    for (var pid in KEYWORD_MAP) {
      if (!KEYWORD_MAP.hasOwnProperty(pid)) continue;
      var words = KEYWORD_MAP[pid];
      for (var i = 0; i < words.length; i++) {
        if (lower.indexOf(words[i].toLowerCase()) !== -1) {
          scores[pid]++;
        }
      }
    }
    var maxScore = 0;
    var bestPid = 4; // Default
    for (var p in scores) {
      if (scores.hasOwnProperty(p) && scores[p] > maxScore) {
        maxScore = scores[p];
        bestPid = parseInt(p);
      }
    }
    return bestPid;
  }

  // Helper: match indicador contra auto-resultados por keyword
  // 📦562 — Ampliado con búsqueda directa del autoKey en el texto del indicador.
  // Si el autoKey es "incidencia" y el indicador dice "Incidencia Enfermedad Laboral",
  // matchea sin pasar por KEYWORD_MAP. Esto cubre keywords que faltaban en el map.
  // 📦562b — FIX: si TODOS los matches tienen porcentajeReal = 0 (porque la meta no
  // se leyó del Excel de objetivos), se asigna el match igualmente para que A1
  // (fallback) pueda usar el valorTextoDisponible y comparar con la meta del indicador.
  function matchAutoResultado(indicatorText, autoResultados) {
    if (!autoResultados || Object.keys(autoResultados).length === 0) return null;
    var lower = (indicatorText || '').toLowerCase();

    var bestMatch = null;
    var bestScore = 0;

    function crearMatch(autoKey, autoVal) {
      return {
        porcentajeReal: autoVal.porcentajeReal,
        source: 'auto',
        keyword: autoKey,
        resultado: autoVal.resultado || null  // 📦562b: propagar para A1
      };
    }

    // ESTRATEGIA 1: búsqueda directa del autoKey en el texto del indicador
    for (var directKey in autoResultados) {
      if (!autoResultados.hasOwnProperty(directKey)) continue;
      var directLower = directKey.toLowerCase();
      if (directLower.length < 3) continue;
      if (lower.indexOf(directLower) !== -1) {
        var directAuto = autoResultados[directKey];
        if (directAuto && typeof directAuto.porcentajeReal === 'number' && directAuto.porcentajeReal > bestScore) {
          bestMatch = crearMatch(directKey, directAuto);
          bestScore = directAuto.porcentajeReal;
        }
      }
    }

    // ESTRATEGIA 2: keywords del KEYWORD_MAP
    for (var pidStr in KEYWORD_MAP) {
      if (!KEYWORD_MAP.hasOwnProperty(pidStr)) continue;
      var kws = KEYWORD_MAP[parseInt(pidStr)];
      for (var k = 0; k < kws.length; k++) {
        var kw = kws[k].toLowerCase();
        if (lower.indexOf(kw) === -1) continue;
        for (var autoKey in autoResultados) {
          if (!autoResultados.hasOwnProperty(autoKey)) continue;
          var autoLower = autoKey.toLowerCase();
          if (autoLower.indexOf(kw) !== -1 || kw.indexOf(autoLower) !== -1) {
            var auto = autoResultados[autoKey];
            if (auto && typeof auto.porcentajeReal === 'number' && auto.porcentajeReal > bestScore) {
              bestMatch = crearMatch(autoKey, auto);
              bestScore = auto.porcentajeReal;
            }
          }
        }
      }
    }

    // 📦562b — ESTRATEGIA 3: si no se encontró match con porcentajeReal > 0,
    // buscar matches con porcentajeReal = 0 para que A1 pueda usar el valorTexto.
    if (bestMatch === null) {
      for (var directKey2 in autoResultados) {
        if (!autoResultados.hasOwnProperty(directKey2)) continue;
        var directLower2 = directKey2.toLowerCase();
        if (directLower2.length < 3) continue;
        if (lower.indexOf(directLower2) !== -1) {
          bestMatch = crearMatch(directKey2, autoResultados[directKey2]);
          break;
        }
      }
    }
    if (bestMatch === null) {
      for (var pidStr2 in KEYWORD_MAP) {
        if (!KEYWORD_MAP.hasOwnProperty(pidStr2)) continue;
        var kws2 = KEYWORD_MAP[parseInt(pidStr2)];
        for (var k2 = 0; k2 < kws2.length; k2++) {
          var kw2 = kws2[k2].toLowerCase();
          if (lower.indexOf(kw2) === -1) continue;
          for (var autoKey2 in autoResultados) {
            if (!autoResultados.hasOwnProperty(autoKey2)) continue;
            var autoLower2 = autoKey2.toLowerCase();
            if (autoLower2.indexOf(kw2) !== -1 || kw2.indexOf(autoLower2) !== -1) {
              bestMatch = crearMatch(autoKey2, autoResultados[autoKey2]);
              break;
            }
          }
          if (bestMatch !== null) break;
        }
        if (bestMatch !== null) break;
      }
    }

    return bestMatch;
  }

  try {
    // 1. Buscar la carpeta de Gestión Integral
    var posiblesNombres = [
      '2. Gestión Integral',
      '2. Gestion Integral',
      '2. Gestión Integral del SG-SST'
    ];

    var gestionIntegralPath = null;
    for (var n = 0; n < posiblesNombres.length; n++) {
      var pIntento = path.join(basePath, posiblesNombres[n]);
      if (fs.existsSync(pIntento)) {
        gestionIntegralPath = pIntento;
        break;
      }
    }

    if (!gestionIntegralPath) return stats;

    // 2. Buscar el archivo Excel
    var objetivosPath = path.join(gestionIntegralPath, '2.2.1 Objetivos SST');
    var objetivosPathAlt = path.join(gestionIntegralPath, '2.2 Objetivos SST');
    var objetivosPathAlt2 = path.join(gestionIntegralPath, '2.2 Objetivos');

    var rutaFinal = null;
    if (fs.existsSync(objetivosPath)) rutaFinal = objetivosPath;
    else if (fs.existsSync(objetivosPathAlt)) rutaFinal = objetivosPathAlt;
    else if (fs.existsSync(objetivosPathAlt2)) rutaFinal = objetivosPathAlt2;

    if (!rutaFinal || !fs.existsSync(rutaFinal)) return stats;

    var files = await fsp.readdir(rutaFinal);
    var objetivosFiles = files.filter(function (f) {
      return (f.endsWith('.xlsx') || f.endsWith('.xls')) && !f.startsWith('~$');
    });

    if (objetivosFiles.length === 0) return stats;

    var filePath = path.join(rutaFinal, objetivosFiles[0]);

    // 3. Leer el Excel (misma estructura que load-objetivos-excel-data)
    var workbook = xlsx.readFile(filePath);
    var sheetName = workbook.SheetNames[0];
    var worksheet = workbook.SheetNames.length > 0 ? workbook.Sheets[sheetName] : null;
    if (!worksheet) return stats;

    // Datos desde fila 6 (índice 5) — igual que load-objetivos-excel-data
    var data = xlsx.utils.sheet_to_json(worksheet, { header: 1, defval: '' });
    var startIndex = 5;

    var objectivesData = [];
    for (var r = startIndex; r < data.length; r++) {
      var row = data[r];
      if (!row || !row[1]) continue;
      var objectiveValue = row[1] ? row[1].toString() : '';
      if (objectiveValue.trim() === '') continue;
      objectivesData.push({
        id: objectivesData.length + 1,
        objective: objectiveValue,
        indicator: row[2] ? row[2].toString() : '',
        formula: row[3] ? row[3].toString() : '',
        goal: row[4] ? row[4].toString() : '',
        frequency: row[5] ? row[5].toString() : '',
        responsible: row[6] ? row[6].toString() : '',
        principleId: row[7] ? parseInt(row[7]) || null : null
      });
    }

    if (objectivesData.length === 0) return stats;

    // 4. Leer resultados manuales (JSON en misma carpeta que el Excel)
    var resultadosManuales = {};
    var jsonPath = path.join(path.dirname(filePath), 'resultados-objetivos.json');
    try {
      if (fs.existsSync(jsonPath)) {
        var content = await fsp.readFile(jsonPath, 'utf8');
        var parsed = JSON.parse(content);
        resultadosManuales = (parsed && parsed.resultados) || {};
      }
    } catch (e) {
      sendLog('[MAIN][Objetivos] No se pudo leer resultados manuales: ' + e.message, 'WARN');
    }

    // 5. Calcular auto-resultados (de submódulos: capacitaciones, presupuesto, etc.)
    var autoResultados = {};
    if (companyName) {
      try {
        autoResultados = await calculateAutoResultados(companyName);
      } catch (e) {
        sendLog('[MAIN][Objetivos] Error en calculateAutoResultados: ' + e.message, 'WARN');
      }
    }

    // 6. Agrupar por objetivo (mismo método que objetivos-sst-viewer.js buildGroups)
    //    Esto asegura que el groupIdx coincida con el del viewer para matchear resultados.
    var groupMap = {};
    var groupOrder = [];
    objectivesData.forEach(function (item) {
      var key = (item.objective || '').trim();
      if (!groupMap[key]) {
        groupMap[key] = [];
        groupOrder.push(key);
      }
      groupMap[key].push(item);
    });

    // 7. Para cada grupo/indicador, calcular cumplimiento
    var groupIdx = 0;
    groupOrder.forEach(function (objectiveKey) {
      var indicatorsInGroup = groupMap[objectiveKey];
      var indIdx = 0;

      indicatorsInGroup.forEach(function (ind) {
        var compKey = groupIdx + '-' + indIdx;

        // Determinar principio: manual (col H) o auto-detectado por keywords
        var pid = ind.principleId;
        if (!pid || pid < 1 || pid > 4) {
          pid = autoDetectPrinciple((ind.objective || '') + ' ' + (ind.indicator || ''));
        }

        // Buscar resultado manual por groupIdx-indicatorIdx
        var manual = resultadosManuales[compKey];
        var autoMatch = null;
        var porcentajeReal = null;
        var fuente = null;
        var valorTextoDisponible = null; // 📦561 — texto del valor para parsear en A1 fallback

        if (manual && typeof manual.porcentajeReal === 'number' && manual.porcentajeReal > 0) {
          porcentajeReal = manual.porcentajeReal;
          fuente = 'manual';
          valorTextoDisponible = manual.resultado || null;
        } else {
          // Fallback: auto-resultado por keyword
          autoMatch = matchAutoResultado((ind.objective || '') + ' ' + (ind.indicator || ''), autoResultados);
          if (autoMatch) {
            porcentajeReal = autoMatch.porcentajeReal;
            fuente = 'auto';
            valorTextoDisponible = autoMatch.resultado || null;
          }
        }

        // 📦561 — A1: si porcentajeReal sigue siendo null o 0, intentar parsear
        // el valor (de manual o auto) contra la meta del Excel del indicador.
        // Esto permite que indicadores como "Frecuencia de accidentalidad" con
        // valor 0.0421 y meta "<1" cuenten como cumplidos automáticamente.
        if ((porcentajeReal === null || porcentajeReal === 0) && valorTextoDisponible && ind.goal) {
          var valorNum = parseValorIndicador(valorTextoDisponible);
          if (valorNum !== null) {
            var evalRes = evaluarCumplimientoPorMeta(valorNum, ind.goal);
            if (evalRes.porcentajeReal > 0) {
              porcentajeReal = evalRes.porcentajeReal;
              fuente = fuente ? fuente + '+meta' : 'meta';
            }
          }
        }

        stats.total++;
        stats.porPrincipio[pid].total++;

        // Cumplido si porcentajeReal >= umbral
        if (porcentajeReal !== null && porcentajeReal >= UMBRAL_CUMPLIMIENTO) {
          stats.cumplidos++;
          stats.porPrincipio[pid].cumplidos++;
        }

        indIdx++;
      });
      groupIdx++;
    });

    // 8. Calcular porcentajes
    if (stats.total > 0) {
      stats.porcentaje = Math.round((stats.cumplidos / stats.total) * 100);
    }
    for (var pid2 = 1; pid2 <= 4; pid2++) {
      var p = stats.porPrincipio[pid2];
      if (p.total > 0) {
        p.porcentaje = Math.round((p.cumplidos / p.total) * 100);
      }
    }

    sendLog('[MAIN][Objetivos] Stats calculados: ' + stats.cumplidos + '/' + stats.total +
      ' indicadores cumplen meta (umbral ' + UMBRAL_CUMPLIMIENTO + '%)', 'DEBUG');
  } catch (error) {
    sendLog('[MAIN] Error calculando objetivos stats: ' + error.message, 'WARN');
  }

  return stats;
}

/**
 * Calcular auto-resultados agrupados por principio
 * Mapea keywords de calculateAutoResultados() a los 4 principios del SG-SST
 */
async function calculatePrincipiosAutoResultados(rootPath, companyName) {
  const empty = {
    1: { nombre: 'Prevención', keywords: {}, porcentajePromedio: 0, totalKeywords: 0 },
    2: { nombre: 'Requisitos Legales', keywords: {}, porcentajePromedio: 0, totalKeywords: 0 },
    3: { nombre: 'Satisfacción Cliente', keywords: {}, porcentajePromedio: 0, totalKeywords: 0 },
    4: { nombre: 'Recursos y Mejora', keywords: {}, porcentajePromedio: 0, totalKeywords: 0 }
  };

  try {
    const autoResultados = await calculateAutoResultados(companyName);

    const KEYWORD_TO_PRINCIPIO = {
      // Principio 1: Prevención
      1: ['frecuencia', 'severidad', 'mortalidad', 'mortal', 'accidente', 'at',
          'accidentalidad', 'peligro', 'riesgo', 'nr', 'peligros', 'riesgos',
          'ausentismo', 'incapacidad', 'investigacion', 'inspeccion', 'inspecciones',
          'ifa', 'prevalencia', 'incidencia'],
      // Principio 2: Requisitos Legales
      2: ['evaluacion', 'hallazgo', 'hallazgos', 'politica'],
      // Principio 3: Satisfacción Cliente
      3: ['copasst', 'comite'],
      // Principio 4: Recursos y Mejora
      4: ['capacitacion', 'capacitaciones', 'induccion', 'reinduccion',
          'presupuesto', 'recurso', 'recursos', 'asignacion',
          'plan', 'trabajo', 'actividad', 'plan de trabajo']
    };

    for (const [principioId, keywords] of Object.entries(KEYWORD_TO_PRINCIPIO)) {
      const pid = parseInt(principioId);
      const matched = {};

      for (const kw of keywords) {
        if (autoResultados[kw] && autoResultados[kw].resultado) {
          const data = autoResultados[kw];
          matched[kw] = {
            resultado: data.resultado,
            porcentajeReal: data.porcentajeReal || 0
          };
        }
      }

      const values = Object.values(matched).map(m => m.porcentajeReal).filter(v => v > 0);
      const promedio = values.length > 0
        ? Math.round(values.reduce((s, v) => s + v, 0) / values.length)
        : 0;

      empty[pid] = {
        nombre: empty[pid].nombre,
        keywords: matched,
        porcentajePromedio: promedio,
        totalKeywords: Object.keys(matched).length
      };
    }
  } catch (e) {
    sendLog(`[MAIN] Error calculando principios auto-resultados: ${e.message}`, 'WARN');
  }

  return empty;
}

/**
 * Calcular estadísticas de Plan de Trabajo Anual
 * Replica la lógica de process-excel-data (handler del módulo Plan de Trabajo)
 * @param {string} basePath - Ruta raíz de la empresa
 * @param {number} currentYear - Año actual
 * @returns {Promise<Object>} Stats de plan de trabajo
 */
async function calculatePlanTrabajoStats(basePath, currentYear) {
  const stats = {
    totalActividades: 0,
    actividadesEjecutadas: 0,
    actividadesPendientes: 0,
    /* 📦1182 · Era 197: un número escrito a mano que no salía de ningún lado.
       Ahora se cuenta (las actividades con al menos una marca en el año). */
    actividadesProgramadas: 0,
    porcentajeAvance: 0,
    ultimoMesRegistrado: null,
    estado: 'warning',
    // 📦698 · FIX: conteos por CELDAS (no actividades), consistentes con el
    // dashboard. Cada celda-mes de cada actividad cuenta 1.
    celdasEjecutadas: 0,         // celdas 'C'
    celdasPendientes: 0,         // celdas 'P'
    celdasVencidas: 0,           // celdas 'P' en mes anterior al vigente
    celdasProgramadas: 0,        // total celdas con marca (C o P)
    porcentajeAvanceCeldas: 0,   // % = celdasEjecutadas / celdasProgramadas
    currentMonthIdx: new Date().getMonth(),
  // 📦1118 · La serie mensual del plan (avance acumulado). La curva de la card
  // "Plan de trabajo" sale de aqui y termina en el mismo % que el KPI.
  avancePorMes: new Array(12).fill(0),
  actividadesPorMes: new Array(12).fill(0),
  /* 📦1182 · Las celdas cumplidas de cada mes: el avance acumulado sale de acá,
     así que la curva de la tarjeta termina en el mismo % que el chip. */
  celdasEjecutadasPorMes: new Array(12).fill(0),
  };

  const mesesNombres = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
                 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

  try {
    sendLog(`[Plan Trabajo] Iniciando cálculo para año ${currentYear}`, 'INFO');

    // 1. Buscar carpeta de Gestión Integral
    const posiblesNombres = [
        '2. Gestión Integral',
        '2. Gestion Integral',
        '2. Gestión Integral del SG-SST'
    ];

    let gestionIntegralPath = null;
    for (const nombre of posiblesNombres) {
        const pathIntento = path.join(basePath, nombre);
        sendLog(`[Plan Trabajo] Buscando Gestión Integral en: ${pathIntento}`, 'DEBUG');
        if (fs.existsSync(pathIntento)) {
            gestionIntegralPath = pathIntento;
            sendLog(`[Plan Trabajo] ✅ Gestión Integral encontrada: ${gestionIntegralPath}`, 'INFO');
            break;
        }
    }

    if (!gestionIntegralPath) {
        sendLog(`[Plan Trabajo] ❌ Carpeta Gestión Integral no encontrada`, 'WARN');
        return stats;
    }

    // 2. Buscar carpeta Plan de Trabajo (MÚLTIPLES VARIACIONES)
    const posiblesNombresPlan = [
        '2.4.1 Plan de Trabajo Anual',
        '2.4 Plan de Trabajo Anual',
        '2.4.1 Plan de Trabajo',
        '2.4 Plan de Trabajo',
        'Plan de Trabajo Anual'
    ];

    let planPath = null;
    for (const nombre of posiblesNombresPlan) {
        const pathIntento = path.join(gestionIntegralPath, nombre);
        sendLog(`[Plan Trabajo] Buscando Plan de Trabajo en: ${pathIntento}`, 'DEBUG');
        if (fs.existsSync(pathIntento)) {
            planPath = pathIntento;
            sendLog(`[Plan Trabajo] ✅ Carpeta encontrada: ${planPath}`, 'INFO');
            break;
        }
    }

    if (!planPath) {
        sendLog(`[Plan Trabajo] ❌ Carpeta Plan de Trabajo no encontrada en ninguna variación`, 'WARN');
        // Listar subcarpetas disponibles para debug
        try {
            const subs = await fsp.readdir(gestionIntegralPath);
            sendLog(`[Plan Trabajo] Subcarpetas disponibles: ${subs.join(', ')}`, 'DEBUG');
        } catch (e) {
            // Ignorar error al listar
        }
        return stats;
    }

    // 3. Buscar archivo del año
    const files = await fsp.readdir(planPath);
    sendLog(`[Plan Trabajo] Archivos en carpeta: ${files.join(', ')}`, 'DEBUG');
    
    // 📦1166 · Se elige la COPIA .xlsx si existe: es la que tiene los cambios.
    const planFile = elegirArchivoPlan(files, currentYear);

    if (!planFile) {
        sendLog(`[Plan Trabajo] ❌ No se encontró archivo para el año ${currentYear}`, 'WARN');
        return stats;
    }

    const filePath = path.join(planPath, planFile);
    sendLog(`[Plan Trabajo] ✅ Archivo encontrado: ${planFile}`, 'INFO');

    // 3. Leer Excel
    const workbook = xlsx.readFile(filePath);
    
    // 4. Buscar hoja correcta (misma lógica que process-excel-data)
    let worksheet = null;
    let targetSheetName = "";
    const priorityNames = ['PLAN DE TRABAJO', 'CRONOGRAMA', 'MATRIZ', 'ACTIVIDADES', 'PLAN ANUAL'];
    
    for (const sheetName of workbook.SheetNames) {
        const normalizedName = sheetName.toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        if (priorityNames.some(p => normalizedName.includes(p))) {
            if (normalizedName.includes(currentYear.toString())) {
                targetSheetName = sheetName;
                break;
            }
            if (!targetSheetName) targetSheetName = sheetName;
        }
    }
    
    if (!targetSheetName) targetSheetName = workbook.SheetNames[0];
    worksheet = workbook.Sheets[targetSheetName];
    
    sendLog(`[Plan Trabajo] Hoja seleccionada: "${targetSheetName}"`, 'INFO');

    // 5. Leer como matriz
    const rawData = xlsx.utils.sheet_to_json(worksheet, { header: 1, defval: "" });
    sendLog(`[Plan Trabajo] Total filas: ${rawData.length}`, 'DEBUG');

    // 6. BUSCAR FILA DE ENCABEZADOS (misma lógica que process-excel-data)
    let headerRowIndex = -1;
    let columnMap = {};

    const normalize = (str) => {
        if (!str) return "";
        return str.toString().toLowerCase().trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    };

    for (let i = 0; i < Math.min(15, rawData.length); i++) {
        const row = rawData[i];
        if (!Array.isArray(row)) continue;

        let monthCount = 0;
        let hasActividades = false;
        let hasResponsable = false;

        row.forEach(cell => {
            const val = normalize(cell);
            if (['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'set', 'oct', 'nov', 'dic'].includes(val)) {
                monthCount++;
            }
            if (val.includes('actividad') || val.includes('actividades')) {
                hasActividades = true;
            }
            if (val.includes('responsable')) {
                hasResponsable = true;
            }
        });

        if (monthCount >= 6 && (hasActividades || hasResponsable)) {
            headerRowIndex = i;
            sendLog(`[Plan Trabajo] Encabezados en fila ${i + 1}`, 'INFO');

            row.forEach((cell, colIndex) => {
                const val = normalize(cell);
                if (val === 'n°' || val === 'n' || val === '#' || val === 'numero') {
                    columnMap['numero'] = colIndex;
                } else if (val.includes('actividad')) {
                    columnMap['actividad'] = colIndex;
                } else if (val.includes('responsable')) {
                    columnMap['responsable'] = colIndex;
                } else if (val === 'ene' || val === 'enero') columnMap['enero'] = colIndex;
                else if (val === 'feb' || val === 'febrero') columnMap['febrero'] = colIndex;
                else if (val === 'mar' || val === 'marzo') columnMap['marzo'] = colIndex;
                else if (val === 'abr' || val === 'abril') columnMap['abril'] = colIndex;
                else if (val === 'may' || val === 'mayo') columnMap['mayo'] = colIndex;
                else if (val === 'jun' || val === 'junio') columnMap['junio'] = colIndex;
                else if (val === 'jul' || val === 'julio') columnMap['julio'] = colIndex;
                else if (val === 'ago' || val === 'agosto') columnMap['agosto'] = colIndex;
                else if (val === 'sep' || val === 'set' || val === 'septiembre') columnMap['septiembre'] = colIndex;
                else if (val === 'oct' || val === 'octubre') columnMap['octubre'] = colIndex;
                else if (val === 'nov' || val === 'noviembre') columnMap['noviembre'] = colIndex;
                else if (val === 'dic' || val === 'diciembre') columnMap['diciembre'] = colIndex;
                else if (val.includes('avance') || val.includes('%')) columnMap['avance'] = colIndex;
                else if (val.includes('estado')) columnMap['estado'] = colIndex;
            });
            break;
        }
    }

    // Fallback
    if (headerRowIndex === -1) {
        headerRowIndex = 7;
        columnMap = {
            'numero': 0, 'actividad': 1, 'responsable': 2,
            'enero': 3, 'febrero': 4, 'marzo': 5, 'abril': 6,
            'mayo': 7, 'junio': 8, 'julio': 9, 'agosto': 10,
            'septiembre': 11, 'octubre': 12, 'noviembre': 13, 'diciembre': 14,
            'avance': 15, 'estado': 16
        };
        sendLog(`[Plan Trabajo] Usando fallback: encabezados en fila 8`, 'WARN');
    }

    sendLog(`[Plan Trabajo] ColumnMap: ${JSON.stringify(columnMap)}`, 'DEBUG');

    // 7. PROCESAR FILAS - Replicar lógica de process-excel-data
    const nivel1Keywords = [
        'MEDICINA PREVENTIVA', 'SEGURIDAD INDUSTRIAL', 'HIGIENE INDUSTRIAL',
        'SALUD PÚBLICA', 'BIENESTAR', 'VERIFICACION', 'VERIFICACIÓN', 'INTEGRAL'
    ];
    const nivel2Keywords = [
        'SVE', 'DESORDEN', 'MUSCULO', 'ESQUELÉTICO', 'ERGONOMÍA',
        'ENFERMEDAD', 'SALUD MENTAL', 'ESTRÉS', 'RIESGO', 'BIOMECÁNICO'
    ];
    const nivel3Keywords = ['PLANEAR', 'HACER', 'VERIFICAR', 'ACTUAR', 'PHVA'];

    let ultimoMesIndex = -1;

    for (let i = headerRowIndex + 1; i < rawData.length; i++) {
        const row = rawData[i];
        const actividad = String(row[columnMap['actividad'] || 1] || '').trim();

        // Saltar filas vacías o totales
        if (!actividad || actividad.length < 2) continue;
        if (actividad.toLowerCase().includes('total') ||
            actividad.toLowerCase().includes('velocímetro') ||
            actividad.toLowerCase().includes('velocimetro')) continue;

        // Determinar nivel jerárquico
        let level = 4;
        const normalizedAct = actividad.toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        const colA = String(row[columnMap['numero'] || 0] || '').trim();
        const normalizedColA = colA.toUpperCase().trim();

        // PRIORIDAD 1: Si ColA es número → Nivel 4 (actividad)
        if (colA !== '' && colA !== 'undefined' && !isNaN(parseFloat(colA.replace(',', '.')))) {
            level = 4;
        }
        // PRIORIDAD 2: Marcadores T1, T2, T3
        else if (normalizedColA === 'T1') level = 1;
        else if (normalizedColA === 'T2') level = 2;
        else if (normalizedColA === 'T3') level = 3;
        // PRIORIDAD 3: Keywords
        else if (nivel1Keywords.some(k => normalizedAct.includes(k))) level = 1;
        else if (nivel2Keywords.some(k => normalizedAct.includes(k))) level = 2;
        else if (nivel3Keywords.some(k => normalizedAct === k || normalizedAct.startsWith(k))) level = 3;
        // Fallback
        else level = 2;

        // 8. CONTAR SOLO ACTIVIDADES (Nivel 4)
        if (level !== 4) continue;

        stats.totalActividades++;

        // 9. Verificar si está ejecutada (tiene "C" en algún mes)
        let tieneCompletado = false;
        /* 📦1182 · ¿Tiene alguna marca (C o P) en el año? */
        let tieneMarca = false;
        // 📦1118 · El PRIMER mes con "C" de la actividad: es cuando se cumplio.
        let primerMesC = -1;
        const mesesCols = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
                          'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

        for (let mIndex = 0; mIndex < 12; mIndex++) {
            const mesCol = columnMap[mesesCols[mIndex]];
            if (mesCol !== undefined && row[mesCol] !== undefined) {
                const mesValor = String(row[mesCol]).trim().toLowerCase();
                if (mesValor === 'c') {
                    tieneCompletado = true;
                    tieneMarca = true;
                    if (primerMesC === -1) primerMesC = mIndex;
                    stats.celdasEjecutadasPorMes[mIndex]++;
                    // 📦698 · FIX: contar CELDAS (no actividades)
                    stats.celdasEjecutadas++;
                    stats.celdasProgramadas++;
                    // Track último mes
                    if (mIndex > ultimoMesIndex) {
                        ultimoMesIndex = mIndex;
                        stats.ultimoMesRegistrado = `${mesesNombres[mIndex].substring(0, 3)} ${currentYear}`;
                    }
                } else if (mesValor === 'p') {
                    tieneMarca = true;
                    // 📦698 · FIX: contar CELDAS 'P' y vencidas
                    stats.celdasPendientes++;
                    stats.celdasProgramadas++;
                    if (currentYear === new Date().getFullYear() && mIndex < stats.currentMonthIdx) {
                        stats.celdasVencidas++;
                    }
                }
            }
        }

        if (tieneMarca) stats.actividadesProgramadas++;
        if (tieneCompletado) {
            stats.actividadesEjecutadas++;
        stats.actividadesPorMes[primerMesC]++;
        }
    }

    // 10. Calcular pendientes y porcentaje
    stats.actividadesPendientes = stats.totalActividades - stats.actividadesEjecutadas;

    /* 📦1182 · El % por ACTIVIDADES se conserva en el objeto, pero ya no se
       muestra en ningún lado: el home y el módulo cuentan CELDAS. */
    if (stats.totalActividades > 0) {
        stats.porcentajeAvance = Math.round((stats.actividadesEjecutadas / stats.totalActividades) * 100);
    }

// 📦1118 · El avance acumulado mes a mes. Termina en el mismo % que el KPI,
// asi que la curva no puede mentir sobre el numero grande.
let acum = 0;
for (let m = 0; m < 12; m++) {
    acum += stats.celdasEjecutadasPorMes[m];
    stats.avancePorMes[m] = stats.celdasProgramadas > 0
        ? Math.round((acum / stats.celdasProgramadas) * 100) : 0;
}

    // 📦698 · FIX: calcular también el % por CELDAS (consistente con el dashboard)
    if (stats.celdasProgramadas > 0) {
        stats.porcentajeAvanceCeldas = Math.round((stats.celdasEjecutadas / stats.celdasProgramadas) * 100);
    }

    // 11. Determinar estado
    /* 📦1182 · El semáforo mira el % que se MUESTRA (el de celdas). */
    if (stats.porcentajeAvanceCeldas >= 80) stats.estado = 'ok';
    else if (stats.porcentajeAvanceCeldas >= 50) stats.estado = 'warning';
    else stats.estado = 'danger';

    sendLog(`[Plan Trabajo] Total: ${stats.totalActividades}, Ejecutadas: ${stats.actividadesEjecutadas}, Avance: ${stats.porcentajeAvance}%`, 'INFO');
    sendLog(`[Plan Trabajo] Celdas: Programadas=${stats.celdasProgramadas}, Ejecutadas=${stats.celdasEjecutadas}, Pendientes=${stats.celdasPendientes}, Vencidas=${stats.celdasVencidas}, Avance: ${stats.porcentajeAvanceCeldas}%`, 'INFO');
    sendLog(`[Plan Trabajo] Último registro: ${stats.ultimoMesRegistrado || 'N/A'}`, 'INFO');

  } catch (error) {
    sendLog(`[Plan Trabajo] Error: ${error.message}`, 'ERROR');
  }

  return stats;
}

/**
 * Calcular estadísticas de Rendición de Cuentas
 */
async function calculateRendicionCuentasStats(basePath) {
  const stats = {
    disponible: false,
    actas_realizadas: 0,
    proxima_fecha: null,
    ultima_fecha: null
  };

  try {
    // Intentar múltiples nombres de carpeta (priorizar nombre corto)
    const posiblesNombres = [
        '2. Gestión Integral',        // Nombre corto (primero)
        '2. Gestion Integral',        // Sin tilde
        '2. Gestión Integral del SG-SST'  // Nombre completo
    ];

    let gestionIntegralPath = null;
    for (const nombre of posiblesNombres) {
        const pathIntento = path.join(basePath, nombre);
        if (fs.existsSync(pathIntento)) {
            gestionIntegralPath = pathIntento;
            break;
        }
    }

    if (!gestionIntegralPath) {
        return stats;
    }

    const rendicionPath = path.join(gestionIntegralPath, '2.6 Rendición de cuentas');
    const rendicionPathAlt = path.join(gestionIntegralPath, '2.6 Rendicion de cuentas');

    const rutaFinal = fs.existsSync(rendicionPath) ? rendicionPath : rendicionPathAlt;

    if (!fs.existsSync(rutaFinal)) {
        return stats;
    }

    const files = await fsp.readdir(rutaFinal);
    const actasFiles = files.filter(f => 
        f.toLowerCase().includes('acta') && (f.endsWith('.pdf') || f.endsWith('.docx'))
    );

    stats.actas_realizadas = actasFiles.length;
    stats.disponible = true;   // la carpeta SI existe: ahora el 0 es un cero real

    // Obtener fecha de la última acta
    if (actasFiles.length > 0) {
        const sortedFiles = actasFiles.sort();
        const lastFile = sortedFiles[sortedFiles.length - 1];
        const filePath = path.join(rutaFinal, lastFile);
        const fileStats = await fsp.stat(filePath);
        stats.ultima_fecha = fileStats.mtime;

        // Próxima rendición (aproximadamente 1 año después)
        stats.proxima_fecha = new Date(stats.ultima_fecha);
        stats.proxima_fecha.setFullYear(stats.proxima_fecha.getFullYear() + 1);
    }
  } catch (error) {
    sendLog(`[MAIN] Error calculando rendición de cuentas stats: ${error.message}`, 'WARN');
  }

  return stats;
}

/**
 * Calcular estadísticas de Evaluación Inicial del SG-SST
 * Procesa los PDFs más recientes de Ministerio y ARL (sin filtro estricto por año)
 * @param {string} basePath - Ruta raíz de la empresa
 * @returns {Promise<Object>} Stats de evaluación inicial separados por fuente
 */
async function calculateEvaluacionInicialStats(basePath) {
  const stats = {
    disponible: false,
    combinado: {
      cumplimiento: 0,
      hallazgosCriticos: 0,
      hallazgosParciales: 0,
      hallazgosCumplidos: 0,
      totalHallazgos: 0
    },
    ministerio: {
      disponible: false,
      cumplimiento: 0,
      hallazgosCriticos: 0,
      hallazgosParciales: 0,
      hallazgosCumplidos: 0,
      totalHallazgos: 0,
      ultimoInforme: null,
      fechaProcesamiento: null
    },
    arl: {
      disponible: false,
      cumplimiento: 0,
      hallazgosCriticos: 0,
      hallazgosParciales: 0,
      hallazgosCumplidos: 0,
      totalHallazgos: 0,
      ultimoInforme: null,
      fechaProcesamiento: null
    }
  };

  try {
    // Intentar múltiples nombres de carpeta (priorizar nombre corto)
    const posiblesNombres = [
        '2. Gestión Integral',        // Nombre corto (primero)
        '2. Gestion Integral',        // Sin tilde
        '2. Gestión Integral del SG-SST'  // Nombre completo
    ];

    let gestionIntegralPath = null;
    for (const nombre of posiblesNombres) {
        const pathIntento = path.join(basePath, nombre);
        if (fs.existsSync(pathIntento)) {
            gestionIntegralPath = pathIntento;
            break;
        }
    }

    if (!gestionIntegralPath) {
        return stats;
    }

    const evaluacionPath = path.join(gestionIntegralPath, '2.3.1 Evaluación inicial del SG-SST');
    const evaluacionPathAlt = path.join(gestionIntegralPath, '2.3.1 Evaluacion inicial del SG-SST');

    const rutaFinal = fs.existsSync(evaluacionPath) ? evaluacionPath : evaluacionPathAlt;

    if (!fs.existsSync(rutaFinal)) {
        return stats;
    }

    // Buscar PDFs en la carpeta principal y subcarpetas
    const subfolders = ['', 'Diagnostico Ministerio', 'Diagnostico ARL', 'SGSST'];
    let allPdfFiles = [];

    for (const sub of subfolders) {
        const subPath = sub ? path.join(rutaFinal, sub) : rutaFinal;
        if (fs.existsSync(subPath)) {
            const files = await fsp.readdir(subPath);
            const pdfFiles = files.filter(f => f.toLowerCase().endsWith('.pdf'));
            allPdfFiles = allPdfFiles.concat(pdfFiles.map(f => ({
                name: f,
                path: path.join(subPath, f),
                folder: sub || 'raíz'
            })));
        }
    }

    if (allPdfFiles.length === 0) {
        return stats;
    }

    // Separar por fuente (sin filtro por año)
    const ministerioPdfs = allPdfFiles.filter(f => 
        f.folder.toLowerCase().includes('ministerio') || 
        f.name.toLowerCase().includes('ministerio') ||
        f.name.toLowerCase().includes('resultados calificacion')
    );
    
    // Para ARL: priorizar informes reales (Informe Res 0312) sobre certificaciones
    const arlInformes = allPdfFiles.filter(f => 
        f.folder.toLowerCase().includes('arl') || 
        f.name.toLowerCase().includes('informe res 0312') ||
        f.name.toLowerCase().includes('informe arl')
    );
    const arlCertificaciones = allPdfFiles.filter(f => 
        f.name.toLowerCase().includes('certificacion') && 
        f.name.toLowerCase().includes('arl')
    );
    
    // Usar informes primero, si no hay usar certificaciones
    const arlPdfs = arlInformes.length > 0 ? arlInformes : arlCertificaciones;

    sendLog(`[Evaluacion] PDFs encontrados: ministerio=${ministerioPdfs.length}, arl=${arlPdfs.length} (informes=${arlInformes.length}, certificaciones=${arlCertificaciones.length})`, 'INFO');

    // Función auxiliar para procesar un PDF
    const procesarPdf = async (pdfInfo, fuente) => {
        if (!pdfInfo || pdfInfo.length === 0) return null;
        
        // Ordenar por fecha (más reciente primero)
        const sorted = await Promise.all(
            pdfInfo.map(async (f) => {
                try {
                    const fileStats = await fsp.stat(f.path);
                    return { ...f, mtime: fileStats.mtime };
                } catch (e) {
                    return { ...f, mtime: new Date(0) };
                }
            })
        );
        sorted.sort((a, b) => b.mtime - a.mtime);
        
        const latest = sorted[0];
        sendLog(`[Evaluacion] Procesando ${fuente}: ${latest.name}`, 'INFO');
        
        const EvaluacionPdfParser = require('./utils/evaluacionPdfParser');
        const parser = new EvaluacionPdfParser();
        const result = await parser.parsePdf(latest.path, fuente);
        
        if (result.success && result.metrics) {
            return {
                disponible: true,
                cumplimiento: result.metrics.cumplimiento || 0,
                hallazgosCriticos: result.metrics.noCumplidos || 0,
                hallazgosParciales: result.metrics.parcial || 0,
                hallazgosCumplidos: result.metrics.cumplidos || 0,
                totalHallazgos: result.metrics.totalItems || 0,
                ultimoInforme: latest.name,
                fechaProcesamiento: latest.mtime
            };
        }
        return null;
    };

    // Procesar Ministerio
    if (ministerioPdfs.length > 0) {
        const ministerioStats = await procesarPdf(ministerioPdfs, 'ministerio');
        if (ministerioStats) {
            stats.ministerio = ministerioStats;
        }
    }

    // Procesar ARL
    if (arlPdfs.length > 0) {
        const arlStats = await procesarPdf(arlPdfs, 'arl');
        if (arlStats) {
            stats.arl = arlStats;
        }
    }

    // Calcular combinados (suma de ambos)
    if (stats.ministerio.disponible || stats.arl.disponible) {
        stats.disponible = true;
        
        // Si solo hay uno, usar sus datos como combinado
        if (!stats.ministerio.disponible && stats.arl.disponible) {
            stats.combinado = {
                disponible: true,
                cumplimiento: stats.arl.cumplimiento,
                hallazgosCriticos: stats.arl.hallazgosCriticos,
                hallazgosParciales: stats.arl.hallazgosParciales,
                hallazgosCumplidos: stats.arl.hallazgosCumplidos,
                totalHallazgos: stats.arl.totalHallazgos
            };
        } else if (stats.ministerio.disponible && !stats.arl.disponible) {
            stats.combinado = {
                disponible: true,
                cumplimiento: stats.ministerio.cumplimiento,
                hallazgosCriticos: stats.ministerio.hallazgosCriticos,
                hallazgosParciales: stats.ministerio.hallazgosParciales,
                hallazgosCumplidos: stats.ministerio.hallazgosCumplidos,
                totalHallazgos: stats.ministerio.totalHallazgos
            };
        } else {
            // Ambos disponibles - calcular cumplimiento desde totales sumados
            const totalCumplidos = stats.ministerio.hallazgosCumplidos + stats.arl.hallazgosCumplidos;
            const totalItems = stats.ministerio.totalHallazgos + stats.arl.totalHallazgos;
            stats.combinado = {
                disponible: true,
                cumplimiento: totalItems > 0 ? Math.round((totalCumplidos / totalItems) * 100) : 0,
                hallazgosCriticos: stats.ministerio.hallazgosCriticos + stats.arl.hallazgosCriticos,
                hallazgosParciales: stats.ministerio.hallazgosParciales + stats.arl.hallazgosParciales,
                hallazgosCumplidos: totalCumplidos,
                totalHallazgos: totalItems
            };
        }
    }

    sendLog(`[Evaluacion] Stats calculados: combinado=${stats.combinado.cumplimiento}%, min=${stats.ministerio.cumplimiento}%, arl=${stats.arl.cumplimiento}%`, 'INFO');

  } catch (error) {
    sendLog(`[MAIN] Error calculando evaluación inicial stats: ${error.message}`, 'WARN');
  }

  return stats;
}


// Manejar la carga del archivo normativa-0312.json
ipcMain.handle('load-normativa', async () => {
  try {
    console.log('Handling load-normativa request');
    const normativaPath = path.join(__dirname, 'components', 'config', 'normativa-0312.json');
    const normativaData = await fsp.readFile(normativaPath, 'utf8');
    console.log('Normativa loaded successfully');
    return JSON.parse(normativaData);
  } catch (error) {
    console.error('Error loading normativa:', error);
    // En caso de error, devolver una estructura vacía o valores por defecto
    return {
      escenarios: {}
    };
  }
});

// Manejar el procesamiento de PDFs de evaluación inicial
ipcMain.handle('process-evaluacion-pdf', async (event, pdfPath, sourceType) => {
  try {
    console.log(`[MAIN] Procesando PDF de evaluación: ${pdfPath}, fuente: ${sourceType}`);

    // Importar el parser de PDFs
    const EvaluacionPdfParser = require('./utils/evaluacionPdfParser');
    const parser = new EvaluacionPdfParser();

    // Procesar el PDF
    const result = await parser.parsePdf(pdfPath, sourceType);

    if (result.success) {
      console.log(`[MAIN] PDF procesado exitosamente: ${result.findings.length} hallazgos encontrados`);
      console.log(`[MAIN] Métricas:`, result.metrics);
    } else {
      console.error(`[MAIN] Error procesando PDF: ${result.error}`);
    }

    return result;

  } catch (error) {
    console.error('[MAIN] Error procesando PDF de evaluación:', error);
    return {
      success: false,
      error: error.message,
      year: new Date().getFullYear().toString(),
      source: sourceType,
      findings: [],
      metrics: { cumplimiento: 0, totalItems: 0, cumplidos: 0, noCumplidos: 0, parcial: 0 }
    };
  }
});

// ============================================================================
// GESTIÓN DEL CAMBIO (2.11.1) — IPC Handlers
// ============================================================================

/**
 * Obtiene la ruta del archivo Excel de Gestión del Cambio para una empresa.
 * Navega la estructura mapeada del repositorio de la empresa (patrón obtenerRutaAusentismo).
 * Solo crea directorio como último recurso si la estructura no está mapeada.
 */
async function obtenerRutaGestionCambio(companyName) {
  try {
    const configData = await fsp.readFile(configPath, 'utf8').catch(() => '{}');
    const config = JSON.parse(configData);

    const normalizedName = companyName.toLowerCase().trim();
    const companyKey = Object.keys(config.companyPaths || {}).find(
      k => k.toLowerCase().trim() === normalizedName
    );
    const companyConfig = companyKey ? config.companyPaths[companyKey] : null;

    if (!companyConfig) {
      console.error(`[GestionCambio] No se encontró configuración para empresa: ${companyName}`);
      return null;
    }

    // Helper: normalizar string para comparación flexible (ignora tildes, mayúsculas, espacios extra)
    const norm = (s) => String(s).toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ').trim();

    // Búsqueda flexible: el key puede contener prefijos numéricos como "2. Gestión Integral"
    function findDirFlexible(subdirs, target) {
      if (!subdirs) return null;
      const tgt = norm(target);
      for (const [key, value] of Object.entries(subdirs)) {
        const k = norm(key);
        // Coincidencia exacta, o el key contiene el target, o el target coincide con la parte sin prefijo numérico
        const kSinPrefijo = k.replace(/^\d+[\s.]+/, '');
        if (k === tgt || k.includes(tgt) || kSinPrefijo === tgt) return value;
      }
      return null;
    }

    // Intentar navegar la estructura mapeada del repositorio
    const rootStructure = companyConfig.structure?.structure;
    if (rootStructure?.subdirectories) {
      // Buscar carpeta "Gestión Integral" en el nivel raíz
      const gestionIntegral = findDirFlexible(rootStructure.subdirectories, 'Gestion Integral');

      if (gestionIntegral) {
        // Buscar subcarpeta "Gestión del Cambio" dentro de Gestión Integral
        const gcDir = findDirFlexible(gestionIntegral.subdirectories, 'Gestion del Cambio');

        // Usar la subcarpeta si existe, si no usar Gestión Integral directamente
        const targetDir = gcDir || gestionIntegral;
        if (targetDir.path) {
          const excelPath = path.join(targetDir.path, 'GI-FO-059_GestionDelCambio.xlsx');
          console.log(`[GestionCambio] Ruta en repositorio: ${excelPath}`);
          return excelPath;
        }
      }
    }

    // Fallback: usar raíz de la empresa + "Gestión Integral" (sin crear subcarpeta "2.11.1")
    const root = companyConfig.root || companyConfig.ruta_base;
    if (!root) {
      console.error(`[GestionCambio] No se encontró ruta raíz para empresa: ${companyName}`);
      return null;
    }

    const fallbackDir = path.join(root, 'Gestión Integral');
    await fsp.mkdir(fallbackDir, { recursive: true });
    console.warn(`[GestionCambio] Carpeta Gestión Integral no encontrada en estructura. Usando fallback: ${fallbackDir}`);
    return path.join(fallbackDir, 'GI-FO-059_GestionDelCambio.xlsx');

  } catch (err) {
    console.error('[GestionCambio] Error obteniendo ruta:', err);
    return null;
  }
}

/**
 * Re-aplica los keys de columna al worksheet después de leer un archivo xlsx.
 * ExcelJS no persiste los column keys en el archivo — solo existen en memoria
 * cuando se crean con ws.columns. Sin esto, row.getCell('id') falla.
 */
function applyGestionCambioColumnKeys(worksheet) {
  if (!worksheet) return;
  const keys = [
    'id','fecha','areaEjecutora','areaUsuaria','responsable','cargo',
    'descripcion','justificacion','tipoCambio','nivelRiesgo','estado',
    'riesgoAntes','riesgoDespues','introducePeligros','modificaRiesgos',
    'fechaEjecucion','controlesImplementados','controlesEficaces',
    'fechaCierre','jsonFull',
  ];
  keys.forEach((key, i) => {
    const col = worksheet.getColumn(i + 1);
    if (col) col.key = key;
  });
}

/**
 * Asegura que el archivo Excel exista con la estructura correcta.
 */
async function ensureGestionCambioExcel(filePath) {
  if (fs.existsSync(filePath)) return;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'K+AIR SG-SST';
  workbook.lastModifiedBy = 'K+AIR SG-SST';

  // Hoja principal de cambios
  const ws = workbook.addWorksheet('Cambios', {
    properties: { tabColor: { argb: '174EA6' } }
  });

  ws.columns = [
    { header: 'ID', key: 'id', width: 20 },
    { header: 'Fecha', key: 'fecha', width: 14 },
    { header: 'Área Ejecutora', key: 'areaEjecutora', width: 20 },
    { header: 'Área Usuaria', key: 'areaUsuaria', width: 20 },
    { header: 'Responsable', key: 'responsable', width: 25 },
    { header: 'Cargo', key: 'cargo', width: 20 },
    { header: 'Descripción', key: 'descripcion', width: 40 },
    { header: 'Justificación', key: 'justificacion', width: 40 },
    { header: 'Tipo de Cambio', key: 'tipoCambio', width: 30 },
    { header: 'Nivel de Riesgo', key: 'nivelRiesgo', width: 15 },
    { header: 'Estado', key: 'estado', width: 15 },
    { header: 'Riesgo Antes', key: 'riesgoAntes', width: 15 },
    { header: 'Riesgo Después', key: 'riesgoDespues', width: 15 },
    { header: 'Introduce Peligros', key: 'introducePeligros', width: 15 },
    { header: 'Modifica Riesgos', key: 'modificaRiesgos', width: 15 },
    { header: 'Fecha Ejecución', key: 'fechaEjecucion', width: 14 },
    { header: 'Controles Implementados', key: 'controlesImplementados', width: 15 },
    { header: 'Controles Eficaces', key: 'controlesEficaces', width: 15 },
    { header: 'Fecha Cierre', key: 'fechaCierre', width: 14 },
    { header: 'Datos Completos (JSON)', key: 'jsonFull', width: 50 },
  ];

  // Estilo de header
  ws.getRow(1).eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '174EA6' } };
    cell.font = { color: { argb: 'FFFFFFFF' }, bold: true, size: 10 };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  await workbook.xlsx.writeFile(filePath);
  console.log(`[GestionCambio] Archivo Excel creado: ${filePath}`);
}

/**
 * 📦XXX — Clasifica un estado de cambio en una de las 5 etapas del pipeline.
 * Misma lógica que gestion-cambio-v2.js#renderPipeline.
 */
function classifyCambioPipeline(estado) {
  const e = String(estado || '').toLowerCase().trim();
  if (e === 'solicitud' || e === 'pendiente') return 'solicitud';
  if (e === 'en evaluación' || e === 'en evaluacion') return 'evaluacion';
  if (e === 'aprobado' || e === 'aprobada') return 'aprobado';
  if (e === 'en ejecución' || e === 'en ejecucion' || e === 'en proceso') return 'ejecucion';
  if (e === 'cerrado' || e === 'cerrada' || e === 'cancelado' || e === 'cancelada' ||
      e === 'no aprobado' || e === 'no aprobada' || e === 'completado' || e === 'completada') return 'cerrado';
  return 'solicitud'; // catch-all para estados vacíos o desconocidos
}

/**
 * 📦XXX — Clasifica una fecha en un bucket de antigüedad en días.
 * Retorna null si la fecha es inválida o vacía.
 */
function classifyCambioAging(fecha, hoy) {
  if (!fecha) return null;
  let d;
  try {
    d = new Date(fecha);
    if (isNaN(d.getTime())) return null;
  } catch (e) {
    return null;
  }
  const days = Math.floor((hoy.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
  if (days < 0) return '0_15'; // fechas futuras: tratar como recientes
  if (days <= 15) return '0_15';
  if (days <= 30) return '16_30';
  if (days <= 60) return '31_60';
  return '60_plus';
}

/**
 * 📦XXX — Agrega stats a partir de un array de cambios (función pura testeable).
 * Devuelve { pipeline: {solicitud, evaluacion, aprobado, ejecucion, cerrado},
 *           aging: {0_15, 16_30, 31_60, 60_plus}, total, pending }
 * - `total` cuenta todos los cambios
 * - `pending` cuenta los que NO están cerrados (para aging)
 */
function aggregateCambioStats(changes, hoy) {
  hoy = hoy || new Date();
  const pipeline = { solicitud: 0, evaluacion: 0, aprobado: 0, ejecucion: 0, cerrado: 0 };
  const aging = { '0_15': 0, '16_30': 0, '31_60': 0, '60_plus': 0 };
  let total = 0;
  let pending = 0;

  if (!Array.isArray(changes)) return { pipeline, aging, total: 0, pending: 0 };

  for (const ch of changes) {
    total++;
    const stage = classifyCambioPipeline(ch.estado);
    pipeline[stage]++;

    if (stage !== 'cerrado') {
      pending++;
      const bucket = classifyCambioAging(ch.fecha, hoy);
      if (bucket) aging[bucket]++;
    }
  }

  return { pipeline, aging, total, pending };
}

/**
 * 📦XXX — Calcular estadísticas agregadas de Gestión del Cambio (2.11.1).
 * Usado por el home de Gestión Integral para renderizar 2 widgets:
 *   - Pipeline: 5 etapas (solicitud → evaluacion → aprobado → ejecucion → cerrado)
 *   - Aging: 4 buckets de antigüedad de los cambios PENDIENTES
 * Retorna shape: { pipeline, aging, total, pending, disponible }
 */
async function calculateCambioStats(companyName) {
  const empty = {
    pipeline: { solicitud: 0, evaluacion: 0, aprobado: 0, ejecucion: 0, cerrado: 0 },
    aging: { '0_15': 0, '16_30': 0, '31_60': 0, '60_plus': 0 },
    total: 0,
    pending: 0,
    disponible: false
  };

  try {
    const filePath = await obtenerRutaGestionCambio(companyName);
    if (!filePath) {
      return empty;
    }

    await ensureGestionCambioExcel(filePath);

    if (!fs.existsSync(filePath)) {
      return empty;
    }

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(filePath);
    const worksheet = workbook.getWorksheet('Cambios');

    if (!worksheet || worksheet.rowCount <= 1) {
      return { ...empty, disponible: true };
    }

    applyGestionCambioColumnKeys(worksheet);

    const changes = [];
    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber === 1) return; // Saltar header
      const fechaCell = row.getCell('fecha').value;
      const fechaStr = fechaCell instanceof Date
        ? fechaCell.toISOString().split('T')[0]
        : (typeof fechaCell === 'string' ? fechaCell : null);
      changes.push({
        estado: row.getCell('estado').value,
        fecha: fechaStr
      });
    });

    return { ...aggregateCambioStats(changes), disponible: true };
  } catch (error) {
    sendLog(`[MAIN] Error calculando gestión del cambio stats: ${error.message}`, 'WARN');
    return empty;
  }
}

/**
 * Carga todos los cambios del archivo Excel.
 */
ipcMain.handle('gestion-cambio-load-data', async (event, companyName) => {
  try {
    const filePath = await obtenerRutaGestionCambio(companyName);
    if (!filePath) {
      return { success: false, error: { code: 'COMPANY_NOT_FOUND', message: 'Empresa no encontrada' } };
    }

    await ensureGestionCambioExcel(filePath);

    if (!fs.existsSync(filePath)) {
      return { success: true, data: { changes: [], metrics: { pending: 0, highRisk: 0, active: 0, month: 0 } } };
    }

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(filePath);
    const worksheet = workbook.getWorksheet('Cambios');

    if (!worksheet || worksheet.rowCount <= 1) {
      return { success: true, data: { changes: [], metrics: { pending: 0, highRisk: 0, active: 0, month: 0 } } };
    }

    // ExcelJS no persiste los keys de columna en el archivo xlsx —
    // hay que re-aplicarlos después de leer para que getCell(key) funcione.
    applyGestionCambioColumnKeys(worksheet);

    const changes = [];
    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber === 1) return; // Saltar header

      const rowData = {
        id: row.getCell('id').value,
        fecha: row.getCell('fecha').value,
        areaEjecutora: row.getCell('areaEjecutora').value,
        areaUsuaria: row.getCell('areaUsuaria').value,
        responsable: row.getCell('responsable').value,
        cargo: row.getCell('cargo').value,
        descripcion: row.getCell('descripcion').value,
        justificacion: row.getCell('justificacion').value,
        tipoCambio: row.getCell('tipoCambio').value,
        nivelRiesgo: row.getCell('nivelRiesgo').value,
        estado: row.getCell('estado').value,
        riesgoAntes: row.getCell('riesgoAntes').value,
        riesgoDespues: row.getCell('riesgoDespues').value,
        introducePeligros: row.getCell('introducePeligros').value,
        modificaRiesgos: row.getCell('modificaRiesgos').value,
        fechaEjecucion: row.getCell('fechaEjecucion').value,
        controlesImplementados: row.getCell('controlesImplementados').value,
        controlesEficaces: row.getCell('controlesEficaces').value,
        fechaCierre: row.getCell('fechaCierre').value,
      };

      // Intentar leer JSON completo si existe
      const jsonFull = row.getCell('jsonFull').value;
      if (jsonFull && typeof jsonFull === 'string') {
        try {
          Object.assign(rowData, JSON.parse(jsonFull));
        } catch (e) { /* ignorar */ }
      }

      // Normalizar fecha
      if (rowData.fecha instanceof Date) {
        rowData.fecha = rowData.fecha.toISOString().split('T')[0];
      }

      // Parsear tipoCambio si es string
      if (typeof rowData.tipoCambio === 'string') {
        try {
          rowData.tipoCambio = JSON.parse(rowData.tipoCambio);
        } catch (e) {
          rowData.tipoCambio = [rowData.tipoCambio];
        }
      }

      changes.push(rowData);
    });

    return { success: true, data: { changes } };
  } catch (err) {
    console.error('[GestionCambio] Error al cargar datos:', err);
    return { success: false, error: { code: 'LOAD_ERROR', message: err.message } };
  }
});

/**
 * Guarda o actualiza un cambio en el archivo Excel.
 */
ipcMain.handle('gestion-cambio-save-data', async (event, companyName, changeData) => {
  try {
    const filePath = await obtenerRutaGestionCambio(companyName);
    if (!filePath) {
      return { success: false, error: { code: 'COMPANY_NOT_FOUND', message: 'Empresa no encontrada' } };
    }

    await ensureGestionCambioExcel(filePath);

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(filePath);
    const worksheet = workbook.getWorksheet('Cambios');

    // Re-aplicar keys de columna (ExcelJS no los persiste en xlsx)
    applyGestionCambioColumnKeys(worksheet);

    // Serializar datos complejos como JSON
    const jsonFull = JSON.stringify(changeData);
    const tipoCambioStr = Array.isArray(changeData.tipoCambio)
      ? JSON.stringify(changeData.tipoCambio)
      : (changeData.tipoCambio || '');

    const rowValues = {
      id: changeData.id,
      fecha: changeData.fecha,
      areaEjecutora: changeData.areaEjecutora,
      areaUsuaria: changeData.areaUsuaria,
      responsable: changeData.responsable,
      cargo: changeData.cargo,
      descripcion: changeData.descripcion,
      justificacion: changeData.justificacion,
      tipoCambio: tipoCambioStr,
      nivelRiesgo: changeData.nivelRiesgo,
      estado: changeData.estado,
      riesgoAntes: changeData.riesgoAntes,
      riesgoDespues: changeData.riesgoDespues,
      introducePeligros: changeData.introducePeligros ? 'SI' : 'NO',
      modificaRiesgos: changeData.modificaRiesgos ? 'SI' : 'NO',
      fechaEjecucion: changeData.fechaEjecucion,
      controlesImplementados: changeData.controlesImplementados,
      controlesEficaces: changeData.controlesEficaces,
      fechaCierre: changeData.fechaCierre,
      jsonFull: jsonFull,
    };

    // Buscar si ya existe (por ID) para actualizar
    let existingRow = null;
    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber === 1) return; // saltar cabecera
      if (row.getCell('id').value === changeData.id) {
        existingRow = row;
      }
    });

    if (existingRow) {
      // Actualizar fila existente usando los keys de columna
      Object.keys(rowValues).forEach((key) => {
        existingRow.getCell(key).value = rowValues[key];
      });
      console.log(`[GestionCambio] Cambio actualizado: ${changeData.id}`);
    } else {
      // Agregar nueva fila
      worksheet.addRow(rowValues);
      console.log(`[GestionCambio] Nuevo cambio agregado: ${changeData.id}`);
    }

    await workbook.xlsx.writeFile(filePath);

    return { success: true, data: { id: changeData.id } };
  } catch (err) {
    console.error('[GestionCambio] Error al guardar:', err);
    return { success: false, error: { code: 'SAVE_ERROR', message: err.message } };
  }
});

/**
 * Genera el siguiente ID consecutivo CHG-YYYY-XXX.
 */
ipcMain.handle('gestion-cambio-generate-id', async (event, companyName) => {
  try {
    const filePath = await obtenerRutaGestionCambio(companyName);
    if (!filePath) {
      return { success: false, error: { code: 'COMPANY_NOT_FOUND', message: 'Empresa no encontrada' } };
    }

    await ensureGestionCambioExcel(filePath);

    const year = new Date().getFullYear();
    let maxNum = 0;

    if (fs.existsSync(filePath)) {
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.readFile(filePath);
      const worksheet = workbook.getWorksheet('Cambios');

      // Re-aplicar keys de columna (ExcelJS no los persiste en xlsx)
      applyGestionCambioColumnKeys(worksheet);

      worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
        if (rowNumber === 1) return;
        const id = row.getCell('id').value;
        if (id && typeof id === 'string') {
          // Formato CHG-YYYY-XXX
          const match = id.match(/CHG-(\d{4})-(\d+)/);
          if (match && parseInt(match[1]) === year) {
            const num = parseInt(match[2]);
            if (num > maxNum) maxNum = num;
          }
        }
      });
    }

    const nextId = `CHG-${year}-${String(maxNum + 1).padStart(3, '0')}`;
    return { success: true, data: { id: nextId } };
  } catch (err) {
    console.error('[GestionCambio] Error al generar ID:', err);
    const year = new Date().getFullYear();
    return { success: true, data: { id: `CHG-${year}-001` } };
  }
});

/**
 * Actualiza el estado de un cambio (máquina de estados con transiciones validadas).
 * Solo permite transiciones definidas en VALID_TRANSITIONS.
 */
ipcMain.handle('gestion-cambio-update-estado', async (event, companyName, changeId, nuevoEstado, extraData = {}) => {
  const VALID_TRANSITIONS = {
    'Solicitud':     ['En Evaluación'],
    'Pendiente':     ['En Evaluación'],
    'En Evaluación': ['Aprobado', 'No Aprobado'],
    'Aprobado':      ['En Ejecución'],
    'En Ejecución':  ['Cerrado'],
  };

  try {
    const filePath = await obtenerRutaGestionCambio(companyName);
    if (!filePath) {
      return { success: false, error: { code: 'COMPANY_NOT_FOUND', message: 'Empresa no encontrada' } };
    }

    if (!fs.existsSync(filePath)) {
      return { success: false, error: { code: 'NOT_FOUND', message: 'Archivo de datos no encontrado' } };
    }

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(filePath);
    const worksheet = workbook.getWorksheet('Cambios');
    applyGestionCambioColumnKeys(worksheet);

    // Buscar la fila por ID
    let targetRow = null;
    let currentEstado = null;
    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber === 1) return;
      if (row.getCell('id').value === changeId) {
        targetRow = row;
        currentEstado = String(row.getCell('estado').value || '');
      }
    });

    if (!targetRow) {
      return { success: false, error: { code: 'NOT_FOUND', message: `Cambio "${changeId}" no encontrado` } };
    }

    // Validar transición permitida
    const allowed = VALID_TRANSITIONS[currentEstado] || [];
    if (!allowed.includes(nuevoEstado)) {
      return {
        success: false,
        error: {
          code: 'INVALID_TRANSITION',
          message: `No se puede cambiar de "${currentEstado}" a "${nuevoEstado}"`,
        },
      };
    }

    // Actualizar campo estado
    targetRow.getCell('estado').value = nuevoEstado;

    // Campos adicionales opcionales según el estado destino
    if (nuevoEstado === 'En Ejecución' && extraData.fechaEjecucion) {
      targetRow.getCell('fechaEjecucion').value = extraData.fechaEjecucion;
    }
    if (nuevoEstado === 'Cerrado' && extraData.fechaCierre) {
      targetRow.getCell('fechaCierre').value = extraData.fechaCierre;
    }

    // Actualizar jsonFull para mantener consistencia con el estado nuevo
    const jsonCell = targetRow.getCell('jsonFull');
    if (jsonCell.value) {
      try {
        const parsed = JSON.parse(String(jsonCell.value));
        parsed.estado = nuevoEstado;
        Object.assign(parsed, extraData);
        jsonCell.value = JSON.stringify(parsed);
      } catch (e) { /* ignorar si no es JSON válido */ }
    }

    await workbook.xlsx.writeFile(filePath);
    console.log(`[GestionCambio] Transición exitosa: ${changeId} → "${currentEstado}" → "${nuevoEstado}"`);

    return { success: true, data: { id: changeId, estado: nuevoEstado, estadoAnterior: currentEstado } };

  } catch (err) {
    console.error('[GestionCambio] Error al actualizar estado:', err);
    return { success: false, error: { code: 'UPDATE_ERROR', message: err.message } };
  }
});

// --- HANDLERS ONLYOFFICE CON JWT ---

// Handler para generar configuración del editor OnlyOffice con JWT
ipcMain.handle('generate-onlyoffice-config', async (event, payload) => {
    const { filePath, fileName, documentKey } = payload;
    
    console.log('LOG: generate-onlyoffice-config');
    
    try {
        // Importar el módulo del Bridge para obtener configuración JWT
        const bridgePath = path.join(__dirname, 'modules', 'gestion-integral', 'politica', 'onlyoffice-bridge.js');
        
        if (!fs.existsSync(bridgePath)) {
            throw new Error('Archivo OnlyOffice Bridge no encontrado');
        }
        
        // Preparar payload para el Bridge
        const http = require('http');
        const bridgePayload = JSON.stringify({
            filePath: filePath,
            fileName: fileName,
            documentKey: documentKey
        });
        
        return new Promise((resolve, reject) => {
            const options = {
                hostname: 'localhost',
                port: 3011,
                path: '/get-editor-config',
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Content-Length': Buffer.byteLength(bridgePayload)
                }
            };
            
            console.log('[MAIN] Llamando al Bridge para configuración JWT...');
            
            const req = http.request(options, (res) => {
                let data = '';
                
                res.on('data', (chunk) => {
                    data += chunk;
                });
                
                res.on('end', () => {
                    console.log('[MAIN] Configuracion OnlyOffice generada');
                    
                    try {
                        const response = JSON.parse(data);
                        if (response.success) {
                            resolve(response.config);
                        } else {
                            reject(new Error(response.error || 'Error generando configuración'));
                        }
                    } catch (e) {
                        reject(new Error('Error parseando respuesta del Bridge: ' + e.message));
                    }
                });
            });
            
            req.on('error', (e) => {
                console.error('[MAIN] Error conectando al Bridge:', e.message);
                // Fallback: generar configuración local sin JWT para pruebas
                console.warn('[MAIN] Generando configuración local (sin JWT) como fallback');
                
                // Determinar tipo de documento
                const ext = path.extname(filePath).toLowerCase();
                let documentType = 'word';
                if (['.xls', '.xlsx'].includes(ext)) documentType = 'cell';
                if (['.ppt', '.pptx'].includes(ext)) documentType = 'slide';
                
                const localConfig = {
                    document: {
                        fileType: ext.replace('.', ''),
                        key: documentKey,
                        title: fileName,
                        url: `file://${filePath}`,
                        permissions: {
                            edit: true,
                            download: true,
                            print: true,
                            review: true,
                            comment: true,
                            fillForms: true
                        }
                    },
                    documentType: documentType,
                    editorConfig: {
                        mode: 'edit',
                        lang: 'es-ES',
                        user: { id: 'user-1', name: 'Usuario K+AIR' },
                    customization: { autosave: true, forcesave: true }
                },
                    onlyofficeServerUrl: 'http://localhost:8080'
                };
                
                resolve(localConfig);
            });
            
            req.write(bridgePayload);
            req.end();
        });
        
    } catch (error) {
        console.error('[MAIN] Error generando configuración OnlyOffice:', error);
        return { success: false, error: error.message };
    }
});

// --- INTEGRACIÓN ONLYOFFICE BRIDGE SERVER ---
let onlyofficeBridgeServer = null;

// Función para iniciar el servidor OnlyOffice Bridge al iniciar la app
function startOnlyOfficeBridge() {
    try {
        console.log('[MAIN] 🚀 Iniciando OnlyOffice Bridge...');
        
        // Verificar si el módulo de OnlyOffice Bridge existe
        const bridgePath = path.join(__dirname, 'modules', 'gestion-integral', 'politica', 'onlyoffice-bridge.js');
        console.log(`[MAIN] 🔍 Verificando existencia del archivo bridge: ${bridgePath}`);

        if (fs.existsSync(bridgePath)) {
            console.log('[MAIN] ✅ Archivo bridge encontrado, importando módulo...');
            
            // Importar el módulo del Bridge
            const { startServer } = require(bridgePath);
            
            // Iniciar el servidor Bridge
            startServer().then((server) => {
                onlyofficeBridgeServer = server;
                console.log('[MAIN] ✅ Servidor OnlyOffice Bridge iniciado correctamente');
                console.log('[MAIN] 📊 Estado del servidor:', server.listening ? 'ESCUCHANDO' : 'INACTIVO');
            }).catch((err) => {
                console.error('[MAIN] ❌ Error iniciando servidor Bridge:', err);
            });
        } else {
            console.warn('[MAIN] ⚠️ Archivo OnlyOffice Bridge no encontrado, omitiendo servidor');
        }
    } catch (error) {
        console.error('[MAIN] ❌ Excepción iniciando servidor OnlyOffice Bridge:', error.message);
        console.error('[MAIN] Stack trace:', error.stack);
    }
}

// --- SERVIDOR LLM PARA ANÁLISIS DE ACCIDENTES ---
let llmServerProcess = null;
let firmaServiceProcess = null; // firma-service auto-start (puerto 3001)

// Función para limpiar procesos hijos antes de salir
function cleanupProcesses() {
    console.log('[MAIN] 🛡️ Iniciando limpieza profunda de procesos...');
    
    // 1. Cerrar servidor LLM si tenemos la referencia
    if (llmServerProcess) {
        console.log('[MAIN] Cerrando servidor LLM por PID...');
        try {
            if (process.platform === 'win32') {
                const { execSync } = require('child_process');
                execSync(`taskkill /pid ${llmServerProcess.pid} /T /F`);
            } else {
                llmServerProcess.kill('SIGKILL');
            }
            console.log('[MAIN] ✅ Servidor LLM cerrado correctamente');
        } catch (e) {
            console.warn('[MAIN] ⚠️ Error al cerrar servidor LLM (puede que ya no exista):', e.message);
        }
        llmServerProcess = null;
    }

    // firma-service (auto-start puerto 3001)
    if (firmaServiceProcess && firmaServiceProcess.exitCode === null) {
        console.log('[MAIN] Cerrando firma-service por PID...');
        try {
            if (process.platform === 'win32') {
                const { execSync } = require('child_process');
                execSync(`taskkill /pid ${firmaServiceProcess.pid} /T /F`);
            } else {
                firmaServiceProcess.kill('SIGKILL');
            }
            console.log('[MAIN] ✅ firma-service cerrado');
        } catch (e) {
            console.warn('[MAIN] ⚠️ Error al cerrar firma-service (puede que ya no exista):', e.message);
        }
        firmaServiceProcess = null;
    }

    // 2. En Windows, hacer un barrido de procesos de Python residuales
    if (process.platform === 'win32') {
        try {
            const { execSync } = require('child_process');
            console.log('[MAIN] 🔍 Buscando procesos de Python residuales...');
            // Forzar el cierre de cualquier python.exe para asegurar que la carpeta de la app no esté bloqueada
            // Esto es necesario porque algunos procesos pueden no tener referencia directa en el main process
            execSync('taskkill /F /IM python.exe /T', { stdio: 'ignore' });
            console.log('[MAIN] ✅ Barrido de Python completado');
        } catch (e) {
            // Taskkill falla si no hay procesos, es normal
        }
    }
}

// 🔄 RE-AUDIT-2026-09-10 (v0.1.196, P1-1) — Cierre limpio de SQLite
// antes de cualquier quit (auto-update, restart_app, before-quit).
// La DB usa WAL mode (kair.db-wal, kair.db-shm). Sin checkpoint+close,
// esos archivos pueden quedar inconsistentes si Squirrel mata el proceso
// mientras hay transacciones en curso. SQLite recovery en el próximo open
// resuelve la mayoría de los casos, pero con checkpoint explícito es más
// rápido y seguro. Llamado desde before-quit SOLO (no desde
// cleanupProcesses) para no cerrar la DB si cleanupProcesses se invoca
// en otros contextos en el futuro.
function closeDatabaseSafely() {
    if (!db) {
        console.log('[DB] No hay conexión abierta, skip close');
        return;
    }
    try {
        // 1. WAL checkpoint TRUNCATE: fuerza a flush del WAL al main DB
        //    y trunca el archivo WAL. Hace el .wal más pequeño o vacío.
        console.log('[DB] Ejecutando PRAGMA wal_checkpoint(TRUNCATE)...');
        const checkpointResult = db.pragma('wal_checkpoint(TRUNCATE)');
        console.log('[DB] wal_checkpoint result:', JSON.stringify(checkpointResult));
        // 2. Cerrar la conexión better-sqlite3
        console.log('[DB] Cerrando conexión SQLite...');
        db.close();
        db = null;
        console.log('[DB] ✅ DB cerrada limpiamente');
    } catch (err) {
        console.warn('[DB] ⚠️ Error cerrando DB (no crítico):', err.message);
        // No throw — el quit debe continuar
    }
}

// Asegurar limpieza en cualquier intento de cierre
app.on('before-quit', (e) => {
    notificationsService.stopAll();
    cleanupProcesses();
    // v0.1.196 (P1-1): cerrar DB después de matar procesos. Si el user
    // tenía transacciones en curso, se persisten al main DB antes del quit.
    closeDatabaseSafely();
});

// ==========================================================================
// firma-service auto-start (puerto 3001) — patrón copiado de startLlmServer.
// Solo aplica en desarrollo: el servicio aún no viaja en el instalador.
// En producción (app empaquetada) falta la carpeta → se omite en silencio.
// IMPORTANTE: se spawnea con el `node` del sistema (no process.execPath)
// porque firma-service/node_modules (better-sqlite3 nativo) fue compilado
// contra Node del sistema; correrlo con el binario de Electron rompería
// el módulo nativo por ABI distinta.
// ==========================================================================
async function startFirmaService() {
    const http = require('http');

    const firmaDir = app.isPackaged
        ? path.join(process.resourcesPath, 'firma-service')
        : path.join(__dirname, 'firma-service');
    if (!fs.existsSync(path.join(firmaDir, 'src', 'server.js'))) {
        console.log('[MAIN][FIRMA] firma-service no presente en este build — se omite auto-arranque');
        return;
    }

    const checkHealth = () => new Promise((resolve) => {
        const req = http.request({
            hostname: '127.0.0.1', port: 3001, path: '/health', method: 'GET', timeout: 2000
        }, (res) => {
            let data = '';
            res.on('data', (c) => data += c);
            res.on('end', () => {
                // Solo /health da JSON con status — otro ocupante del puerto no lo tiene
                try { resolve(!!JSON.parse(data).status); } catch (e) { resolve(false); }
            });
        });
        req.on('error', () => resolve(false));
        req.on('timeout', () => { req.destroy(); resolve(false); });
        req.end();
    });

    try {
        if (await checkHealth()) {
            console.log('[MAIN][FIRMA] firma-service ya está corriendo (manual o previo) — no se duplica');
            return;
        }

        console.log('[MAIN][FIRMA] Iniciando firma-service en background (puerto 3001)...');
        firmaServiceProcess = spawn('node', [path.join('src', 'server.js')], {
            cwd: firmaDir,
            windowsHide: true,
            stdio: 'ignore'
        });
        firmaServiceProcess.on('error', (err) => {
            // Típico: 'node' no está en el PATH del sistema
            console.error('[MAIN][FIRMA] No se pudo spawner:', err.message);
            firmaServiceProcess = null;
        });

        // Esperar a que levante (Express + migraciones SQLite: rápido, max 15s)
        const MAX_MS = 15000;
        const t0 = Date.now();
        while (Date.now() - t0 < MAX_MS) {
            await new Promise(r => setTimeout(r, 400));
            if (await checkHealth()) {
                console.log('[MAIN][FIRMA] ✅ firma-service listo en ' + ((Date.now() - t0) / 1000).toFixed(1) + 's (PID ' + firmaServiceProcess.pid + ')');
                return;
            }
            if (firmaServiceProcess.exitCode !== null) {
                console.error('[MAIN][FIRMA] El proceso murió al arrancar (exit ' + firmaServiceProcess.exitCode + '). Posible: mejor-sqlite3 incompatible con el Node del PATH. Correr "npm install" dentro de firma-service.');
                firmaServiceProcess = null;
                return;
            }
        }
        console.warn('[MAIN][FIRMA] Timeout esperando a firma-service (' + MAX_MS / 1000 + 's). Firma Electrónica no estará disponible hasta levantarlo manual.');
    } catch (err) {
        console.error('[MAIN][FIRMA] Error en auto-arranque:', err.message);
    }
}

async function startLlmServer() {
    const http = require('http');
    const LLM_SERVER_HOST = '127.0.0.1';
    const LLM_SERVER_PORT = 5555;
    
    // Función para verificar si el servidor ya está corriendo Y el modelo está cargado
    const checkServerHealth = () => {
        return new Promise((resolve) => {
            const req = http.request({
                hostname: LLM_SERVER_HOST,
                port: LLM_SERVER_PORT,
                path: '/health',
                method: 'GET',
                timeout: 5000
            }, (res) => {
                let data = '';
                res.on('data', chunk => data += chunk);
                res.on('end', () => {
                    try {
                        const json = JSON.parse(data);
                        // Solo retornar true si el modelo está cargado
                        resolve(json.model_loaded === true);
                    } catch {
                        resolve(false);
                    }
                });
            });
            req.on('error', () => resolve(false));
            req.on('timeout', () => { req.destroy(); resolve(false); });
            req.end();
        });
    };

    try {
        // Verificar si ya está corriendo con modelo cargado
        const isRunning = await checkServerHealth();
        if (isRunning) {
            console.log('[MAIN] ✅ Servidor LLM ya está corriendo con modelo cargado');
            return;
        }

        console.log('[MAIN] 🚀 Iniciando servidor LLM...');

        // Obtener ruta de Python — usar el resolver robusto para garantizar el Python correcto
        // (no hacer fallback ciego a 'python' del PATH porque ese Python no tiene las dependencias
        // del proyecto como docxtpl, pdfplumber, flask, etc.)
        const pythonPath = await getPython();
        const serverScript = getPythonScriptPath('llm_server.py');

        if (!fs.existsSync(serverScript)) {
            console.warn('[MAIN] ⚠️ Script del servidor LLM no encontrado:', serverScript);
            return;
        }

        // Iniciar servidor en background
        llmServerProcess = spawn(pythonPath, [serverScript], {
            cwd: path.dirname(serverScript),
            detached: true,
            stdio: 'ignore',
            windowsHide: true
        });
        
        llmServerProcess.unref();
        
        // Esperar a que el servidor esté listo Y el modelo esté cargado
        console.log('[MAIN] ⏳ Esperando a que el servidor LLM y el modelo estén listos...');
        console.log('[MAIN] ⏳ Esto puede tardar varios minutos (carga del modelo LLM)...');
        
        const maxAttempts = 600; // 20 minutos máximo (600 * 2 segundos)
        for (let i = 0; i < maxAttempts; i++) {
            await new Promise(resolve => setTimeout(resolve, 2000));
            const ready = await checkServerHealth();
            if (ready) {
                console.log('[MAIN] ✅ Servidor LLM iniciado correctamente con modelo cargado');
                return;
            }
            if (i % 30 === 0) {
                console.log(`[MAIN] ⏳ Cargando modelo LLM... (${Math.floor(i * 2 / 60)}min ${i * 2 % 60}s)`);
            }
        }
        
        console.warn('[MAIN] ⚠️ Timeout esperando al servidor LLM');
        
    } catch (error) {
        console.error('[MAIN] ❌ Error iniciando servidor LLM:', error.message);
    }
}

// ==========================================================================
// Módulo 2.10.1 — Evaluación y Selección de Proveedores y Contratistas
// Handlers IPC para persistencia JSON de datos del módulo
// ==========================================================================

function getESDataDir() {
  // Usar el directorio de datos de la app para almacenar datos del módulo 2.10.1
  const dataDir = path.join(app.getPath('userData'), 'evaluacion-seleccion-data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  return dataDir;
}

function readESFile(filename) {
  try {
    const filePath = path.join(getESDataDir(), filename);
    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, 'utf8');
      return JSON.parse(content);
    }
  } catch (e) { console.error('[2.10.1] Error leyendo ' + filename + ':', e); }
  return [];
}

function writeESFile(filename, data) {
  try {
    const filePath = path.join(getESDataDir(), filename);
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  } catch (e) { console.error('[2.10.1] Error escribiendo ' + filename + ':', e); }
}

ipcMain.handle('get-asociados-es', async () => readESFile('asociados.json'));
ipcMain.handle('save-asociados-es', async (event, data) => writeESFile('asociados.json', data));
ipcMain.handle('get-evaluaciones-es', async () => readESFile('evaluaciones.json'));
ipcMain.handle('save-evaluaciones-es', async (event, data) => writeESFile('evaluaciones.json', data));
ipcMain.handle('get-reevaluaciones-es', async () => readESFile('reevaluaciones.json'));
ipcMain.handle('save-reevaluaciones-es', async (event, data) => writeESFile('reevaluaciones.json', data));
ipcMain.handle('get-noconformidades-es', async () => readESFile('noconformidades.json'));
ipcMain.handle('save-noconformidades-es', async (event, data) => writeESFile('noconformidades.json', data));

// ==========================================================================
// Módulo Ausentismo — Consulta Global de Trabajadores
// Busca en las bases de datos de personal de todas las empresas
// ==========================================================================

/**
 * Obtiene la configuración de empresas con sus rutas de BD de personal
 */
function getEmpresasBDPersonalConfig() {
  // Usar las mismas rutas que el sistema de ausentismo ya tiene funcionando
  const ausentismoRutas = {
    "TEMPOACTIVA": "G:/Mi unidad/2. Trabajo/1. SG-SST/2. Temporales Comfa/1. Tempoactiva Est SAS/3. Gestión de la Salud/3.3.6 Medición del ausentismo por causa médica/GI-FO-076 AUSENTISMO POR ARL Y EPS 2024.xlsx",
    "TEMPOSUM": "G:/Mi unidad/2. Trabajo/1. SG-SST/2. Temporales Comfa/2. Temposum Est SAS/3. Gestión de la Salud/3.3.6 Medición del ausentismo por causa médica/3 AUSENTISMO POR ARL Y EPS (TEMPOSUM) 2024.XLSX",
    "ASEPLUS": "G:/Mi unidad/2. Trabajo/1. SG-SST/2. Temporales Comfa/3. Aseplus/3. Gestión de la Salud/3.3.6 Medición del ausentismo por causa médica/PI-FO-076 AUSENTISMO POR ARL Y EPS (ASEPLUS).XLSX",
    "ASEL": "G:/Mi unidad/2. Trabajo/1. SG-SST/19. Asel S.A.S/3. Gestión de la Salud/3.3.6 Medición del ausentismo por causa médica/A-FR-31 Ausentismo Laboral.xlsx"
  };

  // Construir rutas de BD de personal basadas en la estructura conocida de cada empresa
  const bdRutas = {
    "TEMPOACTIVA": "G:\\Mi unidad\\2. Trabajo\\1. SG-SST\\2. Temporales Comfa\\1. Tempoactiva Est SAS\\Base de Datos Personal Temporales.xlsx",
    "TEMPOSUM": "G:\\Mi unidad\\2. Trabajo\\1. SG-SST\\2. Temporales Comfa\\2. Temposum Est SAS\\Base de Datos Personal Temporales.xlsx",
    "ASEPLUS": "G:\\Mi unidad\\2. Trabajo\\1. SG-SST\\2. Temporales Comfa\\3. Aseplus\\Base de Datos Personal Temporales.xlsx",
    "ASEL": "G:\\Mi unidad\\2. Trabajo\\1. SG-SST\\19. Asel S.A.S\\Formato - Base de datos personal ASEL.xlsx"
  };

  // También intentar obtener empresas dinámicas del config
  let companies = [];
  try {
    const configPath = path.join(app.getPath('userData'), 'config.json');
    if (fs.existsSync(configPath)) {
      const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      if (config.companyPaths) {
        companies = Object.keys(config.companyPaths);
      }
    }
  } catch (e) {
    // Ignorar, usar las conocidas
  }

  // Usar solo las empresas que tienen BD de personal conocida
  const knownEmpresas = Object.keys(bdRutas);
  const empresasFinal = companies.length > 0
    ? knownEmpresas.filter(e => companies.some(c => c.toUpperCase() === e))
    : knownEmpresas;

  return empresasFinal.map(nombre => {
    const key = nombre.toUpperCase();
    const isASEL = key === 'ASEL';
    return {
      nombre: nombre,
      tipoBD: isASEL ? 'ASEL' : 'TEMPORALES',
      rutaBD: bdRutas[key] || null
    };
  }).filter(e => e.rutaBD);
}

/**
 * Lee y normaliza los datos de BD de personal de una empresa
 */
function leerBDPersonal(empresaData) {
  const { nombre, tipoBD, rutaBD } = empresaData;

  if (!fs.existsSync(rutaBD)) {
    console.warn(`[consulta-trabajadores] Archivo no encontrado para ${nombre}: ${rutaBD}`);
    return [];
  }

  try {
    const workbook = xlsx.readFile(rutaBD);
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    const rows = xlsx.utils.sheet_to_json(worksheet, { defval: '' });

    if (rows.length > 0) {
      console.log(`[MAIN] 📊 Columnas detectadas en Excel de ${nombre}:`, Object.keys(rows[0]));
    }

    if (tipoBD === 'ASEL') {
      return rows.map(row => normalizarASEL(row, nombre));
    } else {
      return rows.map(row => normalizarTemporales(row, nombre));
    }
  } catch (error) {
    console.error(`[consulta-trabajadores] Error leyendo ${nombre}:`, error.message);
    return [];
  }
}

/**
 * Normaliza registro de BD Temporales
 */
function normalizarTemporales(row, empresa) {
  return {
    tipoBD: 'TEMPORALES',
    empresa: empresa,
    cedula: String(row['CEDULA'] || '').trim(),
    nombreCompleto: String(row['Nombre Completo'] || '').trim(),
    cargo: String(row['CARGO'] || '').trim(),
    ubicacion: String(row['UBICACIÓN'] || row['UBICACION'] || '').trim(),
    estado: String(row['EST. ACTUAL'] || '').trim(),
    estActual: String(row['EST. ACTUAL'] || '').trim(),
    eps: String(row['EPS/SURA'] || row['EPS'] || '').trim(),
    afp: String(row['AFP'] || '').trim(),
    porcentajeARL: String(row['% ARL'] || '').trim(),
    salario: String(row[' SALARIO '] || '').trim(),
    fechaIngreso: row['FEC. ING.'] || null,
    fecIng: row['FEC. ING.'] || null,
    fechaNacimiento: row['FEC. NAC.'] || null,
    fecNac: row['FEC. NAC.'] || null,
    fechaRetiro: row['FEC. RETIRO'] || null,
    fecRetiro: row['FEC. RETIRO'] || null,
    direccion: String(row['DIRECCION'] || '').trim(),
    telefono1: String(row['TELF 1'] || '').trim(),
    telefono2: String(row['TELF 2'] || '').trim(),
    celular: String(row['CELULAR'] || '').trim(),
    correo: String(row['Correos'] || '').trim(),
    nitEmpresaServicio: String(row['NIT DONDE PRESTA SERVICIO'] || '').trim(),
    empresaServicio: String(row['EMPRESA DONDE PRESTA SERVICIO'] || '').trim(),
  };
}

/**
 * Normaliza registro de BD ASEL
 */
function normalizarASEL(row, empresa) {
  // Función para buscar una columna de forma flexible (ignora tildes, mayúsculas y espacios)
  const getVal = (possibleNames) => {
    for (const name of possibleNames) {
      if (row[name] !== undefined && row[name] !== null) return String(row[name]).trim();
      
      // Búsqueda insensible
      const normalizedTarget = name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      const foundKey = Object.keys(row).find(k => {
        const normalizedKey = k.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        return normalizedKey === normalizedTarget || normalizedKey.includes(normalizedTarget);
      });
      if (foundKey) return String(row[foundKey]).trim();
    }
    return '';
  };

  let fechaNac = getVal(['FECHA DE NACIMIENTO R', 'FECHA DE NACIMIENTO', 'FEC NAC']);
  if (fechaNac && typeof fechaNac === 'number') {
    const str = String(fechaNac);
    if (str.length === 8) {
      const anio = parseInt(str.substring(0, 4));
      const mes = parseInt(str.substring(4, 6)) - 1;
      const dia = parseInt(str.substring(6, 8));
      fechaNac = new Date(anio, mes, dia);
    }
  }

  return {
    tipoBD: 'ASEL',
    empresa: String(getVal(['Empresa']) || empresa || 'ASEL').trim(),
    cedula: getVal(['CEDULA', 'DOCUMENTO', 'IDENTIFICACION']),
    nombreCompleto: getVal(['NOMBRES COMPLETOS FORMATO', 'NOMBRE COMPLETO', 'NOMBRES Y APELLIDOS']),
    cargo: getVal(['CARGO', 'PUESTO']),
    estado: getVal(['ESTADO', 'EST ACTUAL']),
    genero: getVal(['GENERO', 'SEXO']),
    sede: getVal(['SEDE', 'UBICACION']),
    lugarTrabajo: getVal(['LUGAR DE TRABAJO FORMATO', 'LUGAR TRABAJO']),
    tipoContrato: getVal(['TIPO DE CONTRATO', 'CONTRATO']),
    jornadaLaboral: getVal(['JORNADA LABORAL FORMATO', 'JORNADA']),
    eps: getVal(['EPS']),
    fondoPension: getVal(['FONDO DE PENSION', 'PENSION']),
    fondoCesantias: getVal(['FONDO DE CESANTIAS', 'CESANTIAS']),
    salario: getVal(['SALARIO']),
    tasaRiesgo: getVal(['TASA RIESGO', 'RIESGO']),
    fechaIngreso: getVal(['FECHA DE INGRESO', 'FEC ING']),
    fechaNacimiento: fechaNac,
    direccion: getVal(['DIRECCION']),
    municipio: getVal(['MUNICIPIO', 'CIUDAD']),
    barrio: getVal(['BARRIO']),
    celular: getVal(['CELULAR', 'TELEFONO']),
    correo: getVal(['CORREO', 'EMAIL']),
  };
}

/**
 * Filtra trabajadores por cédula y/o nombre
 */
function filtrarTrabajadores(trabajadores, cedula, nombre) {
	const cedulaNorm = String(cedula || '').trim().toLowerCase().replace(/\D/g, '');
	const nombreNorm = String(nombre || '').trim().toLowerCase()
		.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

	return trabajadores.filter(t => {
		const tCedula = String(t.cedula || '').trim().toLowerCase().replace(/\D/g, '');
		const tNombre = String(t.nombreCompleto || '').trim().toLowerCase()
			.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

		const cedulaMatch = cedulaNorm === '' || tCedula.includes(cedulaNorm);
		const nombreMatch = nombreNorm === '' || tNombre.includes(nombreNorm);

		return cedulaMatch && nombreMatch;
	});
}

/**
 * Handler: Consulta global de trabajadores
 */
ipcMain.handle('consultar-trabajadores-global', async (event, params) => {
	try {
		const { cedula = '', nombre = '', empresa = 'all' } = params || {};

    if (!cedula.trim() && !nombre.trim()) {
      return {
        success: false,
        error: { code: 'INVALID_PARAMS', message: 'Se requiere al menos un criterio de búsqueda (cédula o nombre).' }
      };
    }

    const empresasConfig = getEmpresasBDPersonalConfig();
    const empresasABuscar = empresa === 'all'
      ? empresasConfig
      : empresasConfig.filter(e => e.nombre.toUpperCase() === empresa.toUpperCase());

    const resultados = [];
    for (const emp of empresasABuscar) {
      const nombreEmp = emp.nombre || 'Empresa';
      console.log(`[MAIN] 🔎 Buscando en BD de: ${nombreEmp}...`);

      const trabajadores = leerBDPersonal(emp);
      if (!trabajadores || trabajadores.length === 0) {
        console.log(`[MAIN] ⚠️ No se encontraron trabajadores para: ${nombreEmp}`);
        continue;
      }

      console.log(`[MAIN] ✅ ${trabajadores.length} registros cargados para ${nombreEmp}. Filtrando por: "${cedula}" / "${nombre}"`);
      const filtrados = filtrarTrabajadores(trabajadores, cedula, nombre);
      console.log(`[MAIN] 🎯 Coincidencias encontradas en ${nombreEmp}: ${filtrados.length}`);
      resultados.push(...filtrados);
    }

    return {
      success: true,
      data: resultados,
      meta: {
        totalEmpresasConsultadas: empresasABuscar.length,
        totalResultados: resultados.length
      }
    };
  } catch (error) {
    console.error('[consultar-trabajadores-global] Error:', error);
    return {
      success: false,
      error: { code: 'INTERNAL_ERROR', message: error.message || 'Error interno al consultar trabajadores.' }
    };
  }
});

/**
 * Handler: Obtener empresas con BD de personal
 */
ipcMain.handle('obtener-empresas-con-bd-personal', async () => {
  try {
    const empresasConfig = getEmpresasBDPersonalConfig();
    const empresas = empresasConfig.map(e => e.nombre);
    return { success: true, empresas: empresas };
  } catch (error) {
    console.error('[obtener-empresas-con-bd-personal] Error:', error);
    return { success: false, error: { code: 'INTERNAL_ERROR', message: error.message } };
  }
});

// ==========================================================================
// SISTEMA DE CACHÉ DE ESTADÍSTICAS (Optimización de Rendimiento)
// Evita re-leer archivos Excel pesados si no han cambiado en disco.
// ==========================================================================
const statsMemoryCache = new Map();

/**
 * Helper para obtener datos con caché basada en la fecha de modificación del archivo.
 * @param {string} cacheKey - Clave única (empresa + tipo)
 * @param {string[]} filePaths - Lista de rutas de archivos de los que depende el cálculo
 * @param {Function} computeFn - Función que realiza el cálculo real
 */
async function getCachedStats(cacheKey, filePaths, computeFn) {
  try {
    const existingCache = statsMemoryCache.get(cacheKey);
    
    // Obtener timestamps de todos los archivos involucrados
    const currentStats = filePaths.filter(p => p && fs.existsSync(p)).map(p => {
      const s = fs.statSync(p);
      return `${p}:${s.mtimeMs}`;
    }).join('|');

    // Si el caché existe y los archivos no han cambiado, retornar caché
    if (existingCache && existingCache.fingerprint === currentStats) {
      console.log(`[CACHE] Hit para: ${cacheKey}`);
      return existingCache.data;
    }

    // Si no hay caché o cambió el archivo, calcular
    console.log(`[CACHE] Miss/Refresh para: ${cacheKey}. Recalculando...`);
    const newData = await computeFn();
    
    // Guardar en memoria
    statsMemoryCache.set(cacheKey, {
      fingerprint: currentStats,
      data: newData,
      timestamp: Date.now()
    });

    return newData;
  } catch (error) {
    console.error(`[CACHE] Error en gestión de caché para ${cacheKey}:`, error);
    return await computeFn(); // Fallback al cálculo normal
  }
}

// ==========================================================================
// Handler: Estadísticas de Ausentismo (Optimizado con Caché)
//
// 📦459 (2026-07-02) — Refactorizado para corregir bug de contrato + modo degradado.
//
// ANTES (buggy):
//   - Handler retornaba { total, mesActual, year, mes }
//   - Frontend pedía { pendientes, activos } → siempre quedaba en 0 por el fallback
//   - Si archivo no existía → success:false → frontend mostraba 0 sin diagnóstico
//   - Sin distinción entre "pendiente" (sin seguimiento) y "activo" (en seguimiento)
//
// AHORA:
//   - Handler retorna { pendientes, activos, total, year, mes, _missingFile }
//   - "Pendientes": incapacidad >15 días SIN ningún seguimiento registrado
//   - "Activos":    incapacidad >15 días CON seguimiento(s) abierto(s) (no cerrados)
//   - Modo degradado consistente con read-ausentismo-data: success:true con _missingFile:true
//   - Usa la misma lógica de cruce con Seguimiento Casos Medicos.xlsx que el handler adyacente
//
// Reglas de clasificación (basadas en la lógica existente de get-salud-seguimientos-stats):
//   - Solo se cuentan casos con dias > 15 (umbral de seguimiento por condición de salud)
//   - Si NO hay registro en Seguimiento Casos Medicos.xlsx → pendiente (requiere gestión)
//   - Si hay registro Y su último estado es 'recovered'/'recuperado'/'finalizado' → NO se cuenta
//   - Si hay registro Y su último estado es otro (en curso, etc.) → activo
// ==========================================================================
ipcMain.handle('get-ausentismo-stats', async (event, companyName, mode) => {
  const ausentismoFiles = {
    "TEMPOACTIVA": "G:\\Mi unidad\\2. Trabajo\\1. SG-SST\\2. Temporales Comfa\\1. Tempoactiva Est SAS\\3. Gestión de la Salud\\3.3.6 Medición del ausentismo por causa médica\\GI-FO-076 AUSENTISMO POR ARL Y EPS 2024.xlsx",
    "TEMPOSUM": "G:\\Mi unidad\\2. Trabajo\\1. SG-SST\\2. Temporales Comfa\\2. Temposum Est SAS\\3. Gestión de la Salud\\3.3.6 Medición del ausentismo por causa médica\\3 AUSENTISMO POR ARL Y EPS (TEMPOSUM) 2024.XLSX",
    "ASEPLUS": "G:\\Mi unidad\\2. Trabajo\\1. SG-SST\\2. Temporales Comfa\\3. Aseplus\\3. Gestión de la Salud\\3.3.6 Medición del ausentismo por causa médica\\PI-FO-076 AUSENTISMO POR ARL Y EPS (ASEPLUS).XLSX",
    "ASEL": "G:\\Mi unidad\\2. Trabajo\\1. SG-SST\\19. Asel S.A.S\\3. Gestión de la Salud\\3.3.6 Medición del ausentismo por causa médica\\A-FR-31 Ausentismo Laboral.xlsx"
  };

  // 📦459 — Modo degradado: si empresa no está en el mapa O archivo no existe,
  // retornar success:true con _missingFile:true para que el frontend muestre "—"
  // en vez de "0" (que es engañoso — sugiere que no hay datos cuando en realidad
  // no se pudo acceder al archivo).
  const EMPTY_RESULT = { pendientes: 0, activos: 0, total: 0, year: new Date().getFullYear(), mes: '---' };

  if (!companyName || typeof companyName !== 'string') {
    return { success: true, data: { ...EMPTY_RESULT, _missingFile: true, _missingFileReason: 'no_company' }, _missingFile: true };
  }

  const filePath = ausentismoFiles[companyName.toUpperCase()];
  if (!filePath) {
    return { success: true, data: { ...EMPTY_RESULT, _missingFile: true, _missingFileReason: 'company_not_mapped', _details: `Empresa "${companyName}" no tiene ruta de ausentismo configurada` }, _missingFile: true };
  }

  try {
    if (!fs.existsSync(filePath)) {
      return { success: true, data: { ...EMPTY_RESULT, _missingFile: true, _missingFileReason: 'not_found', _expectedPath: filePath, _details: 'Archivo de ausentismo no encontrado en la ruta configurada' }, _missingFile: true };
    }
  } catch (statErr) {
    return { success: true, data: { ...EMPTY_RESULT, _missingFile: true, _missingFileReason: 'unreadable', _expectedPath: filePath, _details: statErr.message }, _missingFile: true };
  }

  // 📦459 (2026-07-02) — Cambio de fuente de cruce:
  //   ANTES: Seguimiento Casos Medicos.xlsx (ruta hardcoded en Documents/ o Google Drive)
  //          → problema: si el archivo no está exactamente en esas rutas, no se encuentra
  //            y todos los casos quedan como "pendientes" (false negatives)
  //   AHORA: PRI.xlsx en la misma carpeta que PI-FO-076 (misma carpeta de ausentismo)
  //          → robusto: PRI.xlsx y PI-FO-076 SIEMPRE coexisten en la misma carpeta
  //          → consistente: usa la misma fuente que la vista de Seguimiento de Incapacidades
  //          → sin rutas hardcoded: usa la misma búsqueda por patrón que ya tenemos
  //
  // Si PRI.xlsx no existe, todos los casos con dias>15 serán clasificados como
  // "pendientes" (no "activos"), que es semánticamente correcto.
  //
  // NOTA: este handler NO construye `companyConfig` desde config.json (usa el mapa
  // hardcoded `ausentismoFiles`). Por eso derivamos el directorio desde `filePath`
  // con `path.dirname()` en vez de construirlo desde `companyConfig.root`.
  const ausentismoDirForPri = path.dirname(filePath);
  let followUpPath = null;
  try {
    const ausentismoEntries = await fsp.readdir(ausentismoDirForPri);
    // PRI.xlsx — buscar archivo que contenga "PRI" en el nombre (exacto o con sufijo)
    const priFile = ausentismoEntries.find(f => {
      const upper = f.toUpperCase();
      // Coincide con "PRI.xlsx", "PRI 2024.xlsx", "PRI_2025.xlsx", etc.
      return upper.includes('PRI') && upper.endsWith('.XLSX') && !upper.startsWith('~$');
    });
    if (priFile) {
      followUpPath = path.join(ausentismoDirForPri, priFile);
      console.log(`[AUSENTISMO-STATS] ✓ PRI.xlsx encontrado: ${followUpPath}`);
    } else {
      console.warn(`[AUSENTISMO-STATS] ⚠ PRI.xlsx NO encontrado en ${ausentismoDirForPri}. Archivos vistos:`,
        ausentismoEntries.filter(f => f.toUpperCase().endsWith('.XLSX')).join(', ') || '(ninguno)');
    }
  } catch (priDirErr) {
    console.warn(`[AUSENTISMO-STATS] No se pudo leer la carpeta de ausentismo para buscar PRI.xlsx: ${priDirErr.message}`);
  }

  const cacheKey = `ausentismo_${companyName.toUpperCase()}`;

  // 📦459 — currentYear se declara ANTES del bloque de carga para que esté
  // disponible en el filtro de año de PRI.xlsx (FIX #4). Antes se declaraba
  // más abajo en el bloque de clasificación, lo que causaba ReferenceError al
  // usarlo en el loop de PRI.
  const _today = new Date();
  const currentYear = _today.getFullYear();

  let resultData;
  try {
    resultData = await getCachedStats(cacheKey, [filePath, followUpPath].filter(Boolean), async () => {
      // 1. Cargar PRI.xlsx (si existe) — fuente de verdad para seguimientos
      let followUpData = {};
      if (followUpPath && fs.existsSync(followUpPath)) {
        try {
          const workbookPRI = xlsx.readFile(followUpPath);
          console.log(`[AUSENTISMO-STATS] PRI.xlsx tiene ${workbookPRI.SheetNames.length} hoja(s): [${workbookPRI.SheetNames.join(', ')}]`);
          // 📦459 (2026-07-02) — BUG RAÍZ ENCONTRADO: antes usábamos SheetNames[0]
          // (primera hoja, que suele ser "Dashboard" o portada con formato no tabular).
          // Python usa explícitamente "Casos en seguimiento" que tiene 630 filas
          // con las cédulas. Ahora replicamos esa lógica: buscar "Casos en
          // seguimiento" / "Seguimiento" / "Casos" / primera hoja como fallback.
          const PRI_SHEET_PRIORITY = [
            'Casos en seguimiento',
            'Seguimiento',
            'Casos',
            'seguimiento',
            'casos en seguimiento'
          ];
          let priSheetName = null;
          for (const candidate of PRI_SHEET_PRIORITY) {
            if (workbookPRI.SheetNames.includes(candidate)) {
              priSheetName = candidate;
              break;
            }
          }
          // Si ninguno matchea, usar la primera que tenga datos tabulares (no Dashboard)
          if (!priSheetName) {
            const sheetNoDashboard = workbookPRI.SheetNames.find(n =>
              !/dashboard|inicio|portada|caratula/i.test(n)
            );
            priSheetName = sheetNoDashboard || workbookPRI.SheetNames[0];
          }
          console.log(`[AUSENTISMO-STATS] Usando hoja: "${priSheetName}"`);

          // 📦459 (2026-07-02) — REFACTOR: en lugar de pelearnos con sheet_to_json
          // y sus fallbacks, iteramos el sheet MANUALMENTE leyendo celdas específicas
          // por coordenadas (igual que hace Python en cargar_todos_registros_pri).
          //
          // Por qué esta es la solución correcta:
          //   1. PRI.xlsx tiene títulos en filas 1-6 y datos en fila 7+. sheet_to_json
          //      con header:6 puede no encontrar las cédulas si los headers están en
          //      otra fila (como en este caso — el header row puede tener otras keys).
          //   2. Python lee por coordenadas (D{fila_idx} para cédula, AV{fila_idx}
          //      para fechaCierre) — independiente del header de la hoja.
          //   3. Las funciones determinarEstado() y calcularPorcentajeAvance()
          //      esperan estructura NESTED `pric.fechaCierre`. Antes construíamos
          //      filas planas y luego añadíamos pric con idx-based mapping (incorrecto
          //      cuando el fallback corría). Ahora construimos ambos en una pasada.
          //
          // Mapeo cell → key (basado en cargar_todos_registros_pri líneas 504-545):
          //   D=3    → cédula
          //   AV=47  → fechaCierre
          //   AW=48  → motivoCierre
          //   BP=65  → fechaReintegro
          //   CB=66  → fechaReincorporacion
          //   CC=67  → tipoReintegro
          //   CD=68  → adaptaciones
          const priSheet = workbookPRI.Sheets[priSheetName];
          const priRange = xlsx.utils.decode_range(priSheet['!ref'] || 'A1');

          // Detectar dinámicamente la fila del header: primera fila que tenga
          // "CEDULA" o "Cédula" o "IDENTIFICACION" en alguna columna. Empezamos
          // desde fila 1 (índice 0). Típicamente será índice 6 (fila 7) según el
          // layout conocido, pero puede variar.
          let headerRowIdx = -1;
          for (let r = 0; r < Math.min(priRange.e.r, 12); r++) {
            for (let c = priRange.s.c; c <= priRange.e.c; c++) {
              const cellAddr = xlsx.utils.encode_cell({ r, c });
              const cell = priSheet[cellAddr];
              if (!cell || cell.v === undefined) continue;
              const v = String(cell.v).toUpperCase();
              if (v.includes('CÉDULA') || v.includes('CEDULA') || v.includes('IDENTIFICACION') || v.includes('IDENTIFICACIÓN')) {
                headerRowIdx = r;
                break;
              }
            }
            if (headerRowIdx >= 0) break;
          }
          // Si no se detectó header, asumir fila 7 (idx 6) por convención del proyecto
          if (headerRowIdx < 0) {
            console.warn('[AUSENTISMO-STATS][📦459] No se detectó fila de header por búsqueda dinámica, usando fila 7 (idx 6) por defecto');
            headerRowIdx = 6;
          }
          console.log(`[AUSENTISMO-STATS][📦459] Header detectado en fila ${headerRowIdx + 1} (índice ${headerRowIdx})`);

          // Construir mapa de headers: col → nombre del header
          const headersMap = {};
          for (let c = priRange.s.c; c <= priRange.e.c; c++) {
            const cellAddr = xlsx.utils.encode_cell({ r: headerRowIdx, c });
            const cell = priSheet[cellAddr];
            headersMap[c] = cell?.v !== undefined ? String(cell.v).trim() : `col_${c}`;
          }

          // Iterar filas de datos (desde headerRowIdx + 1 hasta el final del sheet)
          let debugCierreEncontrado = 0;
          let debugRowsProcesados = 0;
          let debugFilasSaltadas = 0;
          for (let r = headerRowIdx + 1; r <= priRange.e.r; r++) {
            // Cédula: leer celda D (col 3) directamente — igual que Python
            const cedulaCellAddr = xlsx.utils.encode_cell({ r, c: 3 });
            const cedulaCell = priSheet[cedulaCellAddr];
            const cedulaRaw = cedulaCell?.v !== undefined ? String(cedulaCell.v) : '';
            const cedulaClean = cedulaRaw.replace(/[^0-9]/g, '');
            // 📦459 (2026-07-02) — Filtros de validación:
            //  - Cédula vacía: saltar (igual que Python).
            //  - Cédula <6 dígitos: probablemente basura del header row o fila de
            //    totales (vimos "Cédula 3" con valores numéricos como fechaCierre).
            //  - Sin nombre (col C = 2): probablemente fila espuria.
            //  - Sin fecha_inicio (col Z = 25): fila vacía o de resumen.
            if (!cedulaClean) { debugFilasSaltadas++; continue; }
            if (cedulaClean.length < 6) { debugFilasSaltadas++; continue; }

            const nombreCellAddr = xlsx.utils.encode_cell({ r, c: 2 });
            const nombreCell = priSheet[nombreCellAddr];
            const nombre = nombreCell?.v !== undefined ? String(nombreCell.v).trim() : '';
            if (!nombre || nombre.length < 3) { debugFilasSaltadas++; continue; }

            const fechaInicioCellAddr = xlsx.utils.encode_cell({ r, c: 25 });  // Z
            const fechaInicioCell = priSheet[fechaInicioCellAddr];
            const fechaInicioRaw = fechaInicioCell?.v !== undefined ? String(fechaInicioCell.v) : '';
            if (!fechaInicioRaw.trim()) { debugFilasSaltadas++; continue; }

            // 📦459 (2026-07-02) — Filtro de año: solo contar casos del año actual
            // (PRI.xlsx tiene casos de años históricos como 22510880 del 2025 con
            // fechaCierre 2025-04-27 — son "viejos" y no deben contar en el KPI
            // del año en curso). Aceptamos fechas de inicio en el año actual.
            //
            // Las fechas en xlsx pueden venir como:
            //   - Date object (si la celda tiene formato fecha y xlsx lo parsea)
            //   - Excel serial number (más común: e.g. 46078 = 2026-01-01)
            //   - String con formato (e.g. "1/15/2026" o "2026-01-15")
            // Hay que manejar los 3 casos.
            let fechaInicioYear = null;
            const fechaInicioV = fechaInicioCell?.v;
            if (fechaInicioV !== undefined && fechaInicioV !== null) {
              if (fechaInicioV instanceof Date) {
                fechaInicioYear = fechaInicioV.getFullYear();
              } else if (typeof fechaInicioV === 'number') {
                // Excel serial: días desde 1900-01-01 (con bug de 1900 leap year).
                // El epoch de Excel (1900-01-01) = 25569 días desde epoch JS (1970-01-01).
                // Usamos 25569 + (serial - 1) por el bug de 1900-02-29 que Excel asume.
                const excelSerial = fechaInicioV;
                // El -2 compensa: Excel cuenta 1900-01-01 como día 1, pero 1900-02-29 no existió.
                const jsDate = new Date(Math.round((excelSerial - 25569) * 86400 * 1000));
                if (!isNaN(jsDate.getTime())) {
                  fechaInicioYear = jsDate.getUTCFullYear();
                }
              } else {
                // String: buscar año de 4 dígitos (19xx o 20xx) — más estricto que \d{4}
                const matchY = String(fechaInicioV).match(/\b(?:19|20)\d{2}\b/);
                if (matchY) fechaInicioYear = parseInt(matchY[0], 10);
              }
            }
            if (fechaInicioYear !== currentYear) {
              debugFilasSaltadas++;
              continue;
            }

            // Construir row plano con headers de la hoja (para compatibilidad con
            // cualquier código que aún use flat keys)
            const row = {};
            for (let c = priRange.s.c; c <= priRange.e.c; c++) {
              const cellAddr = xlsx.utils.encode_cell({ r, c });
              const cell = priSheet[cellAddr];
              row[headersMap[c]] = cell?.v !== undefined ? cell.v : '';
            }

            // Construir `pric` anidado leyendo celdas específicas (igual que Python)
            const pric = {};
            const PRI_CELL_MAP = [
              { col: 47, key: 'fechaCierre' },         // AV
              { col: 48, key: 'motivoCierre' },        // AW
              { col: 65, key: 'fechaReintegro' },      // BP
              { col: 66, key: 'fechaReincorporacion' },// CB
              { col: 67, key: 'tipoReintegro' },       // CC
              { col: 68, key: 'adaptaciones' }         // CD
            ];
            for (const { col, key } of PRI_CELL_MAP) {
              const cellAddr = xlsx.utils.encode_cell({ r, c: col });
              const cell = priSheet[cellAddr];
              pric[key] = cell?.v !== undefined ? String(cell.v).trim() : '';
            }
            row.pric = pric;

            // Debug: log si encontramos cierres (CARELIS 1047239028 debería aparecer)
            if (pric.fechaCierre) {
              debugCierreEncontrado++;
              if (debugCierreEncontrado <= 3) {
                console.log(`[AUSENTISMO-STATS][📦459] Cédula ${cedulaClean} (${nombre}): fechaCierre="${pric.fechaCierre}", motivoCierre="${pric.motivoCierre}" (celda AV${r + 1}/AW${r + 1})`);
              }
            }

            // Agregar a followUpData indexado por cédula
            if (!followUpData[cedulaClean]) followUpData[cedulaClean] = [];
            followUpData[cedulaClean].push(row);
            debugRowsProcesados++;
          }
          console.log(`[AUSENTISMO-STATS][📦459] PRI procesado: ${debugRowsProcesados} filas válidas (${debugFilasSaltadas} saltadas por filtros), ${debugCierreEncontrado} con fecha de cierre detectada vía celdas AV/AW`);
        } catch (priErr) {
          console.warn('[AUSENTISMO-STATS] No se pudo leer PRI.xlsx:', priErr.message);
          // Continuar con followUpData vacío — todos los casos serán "pendientes"
        }
      } else {
        console.warn('[AUSENTISMO-STATS] ⚠ Sin PRI.xlsx: todos los casos con dias>15 se clasificarán como "pendientes"');
      }

      // 📦459-FIX2 (2026-07-02) — Restaurar cruce GI-FO-076 + PRI.xlsx.
      // Lección: solo PRI no alcanza. GI-FO-076 es la fuente de "qué
      // incapacidades hubo este año con >15 días" (es el archivo vivo donde se
      // registran las incapacidades nuevas). PRI es solo la fuente de "cuál está
      // cerrada o en seguimiento". Sin GI-FO-076, no se veían los casos pendientes
      // del año actual que aún no tienen seguimiento.
      //
      // Flujo:
      //   1. Leer GI-FO-076 hoja de la empresa del año actual
      //   2. Filtrar: cédula válida, año == currentYear, días > 15
      //   3. Agrupar por cédula (una persona puede tener varias incapacidades)
      //   4. Para cada cédula, cruzar con followUpData (PRI):
      //      - pric.fechaCierre → CERRADO
      //      - tiene seguimiento (no cerrado) → ACTIVO
      //      - sin nada en PRI → PENDIENTE
      let giFoEntries = [];  // [{cedula, nombre, dias, anio}]
      if (filePath && fs.existsSync(filePath)) {
        try {
          const workbookAus = xlsx.readFile(filePath);
          // Detectar hoja de la empresa (misma lógica que el otro handler
          // get-salud-seguimientos-stats). Priorizar hojas que contengan el
          // nombre de la empresa en lowercase y NO contengan "CIE" (que es
          // la hoja auxiliar de códigos).
          const companyNameLower = companyName.toLowerCase();
          let ausSheetName = workbookAus.SheetNames.find(s => {
            const sl = s.toLowerCase();
            return sl.includes(companyNameLower) && !sl.includes('cie');
          });
          // Si no hay hoja específica de la empresa, buscar hoja "Tempoactiva <año>"
          // o "PI-FO-076" genérica. Como fallback, tomar la segunda hoja (la primera
          // suele ser "Dashboard" portada).
          if (!ausSheetName) {
            ausSheetName = workbookAus.SheetNames.find(s =>
              !/dashboard|inicio|portada|caratula|cie/i.test(s)
            ) || workbookAus.SheetNames[1] || workbookAus.SheetNames[0];
          }
          console.log(`[AUSENTISMO-STATS][📦459-FIX2] GI-FO-076 hoja: "${ausSheetName}"`);

          const ausSheet = workbookAus.Sheets[ausSheetName];
          const ausRange = xlsx.utils.decode_range(ausSheet['!ref'] || 'A1');

          // Detectar header row dinámicamente: buscar fila que contenga
          // "CEDULA" / "IDENTIFICACION" en alguna columna. Mismo patrón que
          // usamos para PRI.xlsx.
          let headerRowIdx = -1;
          let cCed = -1, cDias = -1, cAnio = -1;
          for (let r = 0; r < Math.min(ausRange.e.r, 15); r++) {
            for (let c = ausRange.s.c; c <= ausRange.e.c; c++) {
              const cellAddr = xlsx.utils.encode_cell({ r, c });
              const cell = ausSheet[cellAddr];
              if (!cell || cell.v === undefined) continue;
              const v = String(cell.v).toUpperCase();
              if (v.includes('CÉDULA') || v.includes('CEDULA') || v.includes('IDENTIFICACION') || v.includes('IDENTIFICACIÓN')) {
                headerRowIdx = r;
                cCed = c;  // 📦459-FIX2 — faltaba esta asignación (BUG detectado por test interno)
                // Aprovechar la misma fila para detectar las otras columnas
                for (let c2 = ausRange.s.c; c2 <= ausRange.e.c; c2++) {
                  const addr2 = xlsx.utils.encode_cell({ r, c: c2 });
                  const cell2 = ausSheet[addr2];
                  if (!cell2 || cell2.v === undefined) continue;
                  // Normalizar para matchear "AÑO" / "ANO" (la NFD decompone la tilde)
                  const v2 = String(cell2.v).toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
                  if (v2.includes('DIAS') && cDias === -1) cDias = c2;
                  if ((v2 === 'ANO' || v2 === 'AÑO') && cAnio === -1) cAnio = c2;
                }
                break;
              }
            }
            if (headerRowIdx >= 0) break;
          }
          console.log(`[AUSENTISMO-STATS][📦459-FIX2] Header GI-FO-076 fila=${headerRowIdx + 1}, cCed=${cCed}, cDias=${cDias}, cAnio=${cAnio}`);

          if (headerRowIdx >= 0 && cCed !== -1 && cDias !== -1) {
            for (let r = headerRowIdx + 1; r <= ausRange.e.r; r++) {
              const cedulaCellAddr = xlsx.utils.encode_cell({ r, c: cCed });
              const cedulaCell = ausSheet[cedulaCellAddr];
              const cedulaRaw = cedulaCell?.v !== undefined ? String(cedulaCell.v) : '';
              const cedulaClean = cedulaRaw.replace(/[^0-9]/g, '');
              if (!cedulaClean || cedulaClean.length < 6) continue;

              const diasCellAddr = xlsx.utils.encode_cell({ r, c: cDias });
              const diasCell = ausSheet[diasCellAddr];
              const diasRaw = diasCell?.v !== undefined ? String(diasCell.v).replace(/,/g, '') : '0';
              const dias = parseInt(diasRaw, 10) || 0;
              if (dias <= 15) continue;

              // Año: si la columna existe, leerla; si no, asumir currentYear
              let anioVal = currentYear;
              if (cAnio !== -1) {
                const anioCellAddr = xlsx.utils.encode_cell({ r, c: cAnio });
                const anioCell = ausSheet[anioCellAddr];
                const anioRaw = anioCell?.v !== undefined ? String(anioCell.v).trim() : '';
                if (anioRaw) {
                  const parsed = parseInt(anioRaw, 10);
                  if (!isNaN(parsed)) anioVal = parsed;
                }
              }
              if (anioVal !== currentYear) continue;

              // Nombre (col 2 = C)
              const nombreCellAddr = xlsx.utils.encode_cell({ r, c: 2 });
              const nombreCell = ausSheet[nombreCellAddr];
              const nombre = nombreCell?.v !== undefined ? String(nombreCell.v).trim() : '';

              giFoEntries.push({ cedula: cedulaClean, nombre, dias, anio: anioVal });
            }
          }
          console.log(`[AUSENTISMO-STATS][📦459-FIX2] GI-FO-076: ${giFoEntries.length} incapacidades del año ${currentYear} con >15 días`);
        } catch (giFoErr) {
          console.warn('[AUSENTISMO-STATS][📦459-FIX2] No se pudo leer GI-FO-076:', giFoErr.message);
        }
      } else {
        console.warn('[AUSENTISMO-STATS][📦459-FIX2] ⚠ Sin GI-FO-076: no se puede calcular el KPI');
      }

      // Agrupar por cédula (una persona puede tener varias incapacidades en GI-FO-076,
      // nos quedamos con la primera que aparezca que sea del año actual).
      const giFoCedulasMap = new Map();
      for (const inc of giFoEntries) {
        if (!giFoCedulasMap.has(inc.cedula)) giFoCedulasMap.set(inc.cedula, inc);
      }

      // 📦459 (2026-07-02) — REFACTOR CRÍTICO: fuente de casos cambiada a PRI.xlsx.
      //
      // ANTES: el handler iteraba el Excel GI-FO-076 "Tempoactiva 2024" (que tiene
      //   datos del 2024) y buscaba cada cédula en PRI.xlsx. Las cédulas del 2024
      //   NO coinciden con las del 2026 — son personas distintas. Resultado: NUNCA
      //   se encontraba cierre en PRI, todos los casos quedaban como PENDIENTE.
      //
      // AHORA: PRI.xlsx es la fuente de verdad para los casos del año actual (2026).
      //   Iteramos `followUpData` directamente. Para cada cédula con seguimiento,
      //   clasificamos según su estado de cierre (pric.fechaCierre / motivoCierre).
      //   Esto replica exactamente lo que hace la vista de Seguimiento, que carga
      //   PRI.xlsx vía Python (buscarTodosRegistrosPRI).
      // 📦459 — currentYear viene del scope padre (declarado antes del callback
      // para uso en el filtro de año de PRI.xlsx). NO redeclarar aquí: al hacer
      // `const currentYear` dentro de este bloque, JS sombea la del padre y
      // TODAS las referencias a `currentYear` dentro del callback (incluyendo
      // las de las líneas anteriores como el filtro de año en PRI) quedan en
      // TDZ hasta que esta línea se ejecute — pero como esta línea está
      // DESPUÉS del filtro, el filtro revienta con
      // "Cannot access 'currentYear' before initialization".
      const today = new Date();
      const MONTH_NAMES_ES = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];
      const currentMonthName = MONTH_NAMES_ES[today.getMonth()];

      // 📦459 — Determinar estado replicando la lógica de determinarEstadoCaso()
      // del componente MedicionAusentismoComponent. Ahora se llama con
      // recordAusentismo={} (vacío) y recordPRI=followUpData[cedula], porque la
      // fuente de verdad es PRI.xlsx.
      function determinarEstado(recordAusentismo, recordPRI) {
        const rAus = recordAusentismo || {};
        const rPri = recordPRI || {};
        const tienePRI = rPri && Object.keys(rPri).length > 0;

        // Detección ampliada de cierre: cubre fecha de cierre tradicional, fecha
        // de reintegro, fecha de alta médica, motivo de cierre, y campos de estado.
        let motivoCierreDetectado = null;
        let fechaCierre = null;
        if (tienePRI) {
          const candidatosCierre = [
            rPri.fecha_cierre, rPri.fechaCierre, rPri.pric?.fechaCierre,
            rPri.fecha_cierre_pric, rPri.pric?.fechaCierrePric,
            rPri.fecha_reintegro, rPri.fechaReintegro, rPri.pric?.fechaReintegro,
            rPri.fecha_alta, rPri.fechaAlta, rPri.pric?.fechaAlta,
            rPri.fecha_cierre_seguimiento, rPri.fechaCierreSeguimiento,
            rPri.motivo_cierre, rPri.motivoCierre,
            rPri.estado_caso, rPri.estadoCaso, rPri.estado,
            rPri['Estado Caso'], rPri['ESTADO']
          ];
          for (const cand of candidatosCierre) {
            if (cand && String(cand).trim() !== '') {
              fechaCierre = cand;
              motivoCierreDetectado = String(cand);
              break;
            }
          }
        }
        if (!fechaCierre) {
          const candidatosExcel = [
            rAus['FECHA CIERRE'], rAus['fecha_cierre'],
            rAus['FECHA CIERRE INC'], rAus['fecha_cierre_inc'],
            rAus['FECHA CIERRE PRIC'], rAus['fecha_cierre_pric'],
            rAus['FECHA REINTEGRO'], rAus['fecha_reintegro'],
            rAus['FECHA ALTA'], rAus['fecha_alta'],
            rAus['MOTIVO CIERRE'], rAus['motivo_cierre']
          ];
          for (const cand of candidatosExcel) {
            if (cand && String(cand).trim() !== '') {
              fechaCierre = cand;
              motivoCierreDetectado = String(cand);
              break;
            }
          }
        }

        if (fechaCierre) return 'CERRADO';

        // Buscar fecha de seguimiento — PRI primero
        let fechaSeguimiento = null;
        if (tienePRI) {
          fechaSeguimiento = rPri.seguimientos?.[0]?.fecha || rPri.fecha_seguimiento_1 || rPri.pric?.fechaSeguimiento1;
        } else {
          fechaSeguimiento = rAus['FECHA SEGUIMIENTO 1'] || rAus['fecha_seguimiento_1'];
        }

        if (fechaSeguimiento) return 'EN SEGUIMIENTO';

        return 'SIN INICIAR';
      }

      let pendientes = 0;
      let activos = 0;
      let cerrados = 0;
      let total = 0;
      const clasificadasLog = [];

      // 📦459-FIX2 (2026-07-02) — Iterar GI-FO-076 (incapacidades del año actual
      // con >15 días) y cruzar con PRI para clasificar cada caso.
      //
      // Antes (FIX1) iterábamos PRI como fuente única → solo veíamos Cédulas
      // que estaban en PRI.xlsx → perdíamos todos los casos del año que aún
      // no tienen seguimiento (los más comunes).
      //
      // Ahora: GI-FO-076 es la fuente de "qué incapacidades hay que gestionar
      // este año". PRI es la fuente de "cuál está cerrada / en seguimiento".
      // Para cada cédula con incapacidad en GI-FO-076:
      //   - buscar en followUpData (PRI)
      //   - pric.fechaCierre → CERRADO
      //   - tiene seguimiento sin cierre → ACTIVO
      //   - sin nada en PRI → PENDIENTE
      console.log(`[AUSENTISMO-STATS][📦459-FIX2] Clasificando ${giFoCedulasMap.size} cédulas únicas desde GI-FO-076 + cruce con PRI.xlsx`);

      giFoCedulasMap.forEach((inc, cedula) => {
        if (!inc) return;

        total++;

        // Buscar en PRI: tomar el row más reciente (último seguimiento)
        const rows = followUpData[cedula];
        const recordPRI = (rows && rows.length > 0) ? rows[rows.length - 1] : null;

        // determinarEstado con recordAusentismo vacío — toda la info viene de PRI
        const estado = determinarEstado({}, recordPRI);

        if (estado === 'CERRADO') {
          cerrados++;
          const motivoCierre = recordPRI?.pric?.motivoCierre || recordPRI?.pric?.fechaCierre || 'cierre detectado';
          clasificadasLog.push(`${cedula} (${inc.nombre}) → CERRADO (motivo: "${motivoCierre}")`);
        } else if (estado === 'EN SEGUIMIENTO') {
          activos++;
          clasificadasLog.push(`${cedula} (${inc.nombre}) → ACTIVO (con seguimiento en PRI, sin cierre)`);
        } else {
          // SIN INICIAR o sin registro en PRI
          pendientes++;
          clasificadasLog.push(`${cedula} (${inc.nombre}) → PENDIENTE (sin seguimiento en PRI, ${inc.dias} días)`);
        }
      });

      // Imprimir log de diagnóstico para auditoría
      if (clasificadasLog.length > 0) {
        console.log(`[AUSENTISMO-STATS] 📋 Clasificación de casos (fuente: PRI.xlsx):`);
        clasificadasLog.forEach(line => console.log(`[AUSENTISMO-STATS]   ${line}`));
        console.log(`[AUSENTISMO-STATS] 📊 Resultado: total=${total}, pendientes=${pendientes}, activos=${activos}, cerrados=${cerrados}`);
      } else {
        console.log(`[AUSENTISMO-STATS] ℹ️ No hay casos en PRI.xlsx (siga usando GI-FO-076 si necesita histórico)`);
      }

      return {
        pendientes,
        activos,
        cerrados,
        total,
        year: currentYear,
        mes: currentMonthName,
        _missingFile: false
      };
    });
  } catch (xlsxErr) {
    // 📦459 — Modo degradado: archivo corrupto o error de parseo
    console.error('[AUSENTISMO-STATS] Error procesando archivo:', xlsxErr.message);
    return {
      success: true,
      data: { ...EMPTY_RESULT, _missingFile: true, _missingFileReason: 'corrupt', _expectedPath: filePath, _details: xlsxErr.message },
      _missingFile: true
    };
  }

  return { success: true, data: resultData };
});

// ==========================================================================
// Handler: Estadísticas de Seguimientos Médicos (Optimizado con Caché)
// ==========================================================================
ipcMain.handle('get-salud-seguimientos-stats', async (event, companyName) => {
  const ausentismoFiles = {
    "TEMPOACTIVA": "G:\\Mi unidad\\2. Trabajo\\1. SG-SST\\2. Temporales Comfa\\1. Tempoactiva Est SAS\\3. Gestión de la Salud\\3.3.6 Medición del ausentismo por causa médica\\GI-FO-076 AUSENTISMO POR ARL Y EPS 2024.xlsx",
    "TEMPOSUM": "G:\\Mi unidad\\2. Trabajo\\1. SG-SST\\2. Temporales Comfa\\2. Temposum Est SAS\\3. Gestión de la Salud\\3.3.6 Medición del ausentismo por causa médica\\3 AUSENTISMO POR ARL Y EPS (TEMPOSUM) 2024.XLSX",
    "ASEPLUS": "G:\\Mi unidad\\2. Trabajo\\1. SG-SST\\2. Temporales Comfa\\3. Aseplus\\3. Gestión de la Salud\\3.3.6 Medición del ausentismo por causa médica\\PI-FO-076 AUSENTISMO POR ARL Y EPS (ASEPLUS).XLSX",
    "ASEL": "G:\\Mi unidad\\2. Trabajo\\1. SG-SST\\19. Asel S.A.S\\3. Gestión de la Salud\\3.3.6 Medición del ausentismo por causa médica\\A-FR-31 Ausentismo Laboral.xlsx"
  };

  const seguimientoFilePath = path.join(app.getPath('documents'), 'Seguimiento Casos Medicos.xlsx');
  const googleDrivePath = "G:\\Mi unidad\\2. Trabajo\\1. SG-SST\\2. Temporales Comfa\\Seguimiento Casos Medicos.xlsx";
  const followUpPath = fs.existsSync(seguimientoFilePath) ? seguimientoFilePath : (fs.existsSync(googleDrivePath) ? googleDrivePath : null);
  const ausPath = ausentismoFiles[companyName.toUpperCase()];

  if (!ausPath || !fs.existsSync(ausPath)) {
    return { success: false, error: 'Archivo de ausentismo no encontrado' };
  }

  const cacheKey = `seguimientos_${companyName.toUpperCase()}`;
  
  const resultData = await getCachedStats(cacheKey, [ausPath, followUpPath], async () => {
    // 1. Cargar Seguimientos (PRI)
    let followUpData = {};
    if (followUpPath && fs.existsSync(followUpPath)) {
      const workbookPRI = xlsx.readFile(followUpPath);
      const rowsPRI = xlsx.utils.sheet_to_json(workbookPRI.Sheets[workbookPRI.SheetNames[0]]);
      rowsPRI.forEach(row => {
        const ced = row['Cédula'] || row['CEDULA'] || row['IDENTIFICACION'] || '';
        const id = String(ced).replace(/[^0-9]/g, '');
        if (id) {
          if (!followUpData[id]) followUpData[id] = [];
          followUpData[id].push(row);
        }
      });
    }

    // 2. Procesar Ausentismo
    const workbookAus = xlsx.readFile(ausPath);
    const companyNameLower = companyName.toLowerCase();
    let sheetName = workbookAus.SheetNames.find(s => 
      s.toLowerCase().includes(companyNameLower) && !s.toLowerCase().includes('cie')
    ) || workbookAus.SheetNames[0];

    const rawData = xlsx.utils.sheet_to_json(workbookAus.Sheets[sheetName], { header: 1 });
    
    let totalPendientesAnio = 0, totalRealizadosAnio = 0, totalPendientesMes = 0, totalRealizadosMes = 0;
    // 📦1130 · Serie de 12 meses: seguimientos CERRADOS por mes de registro.
    const mensual = new Array(12).fill(0);
    const today = new Date();
    const currentYear = today.getFullYear();
    const currentMonthIdx = today.getMonth();
    const MONTH_NAMES_ES = ['ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE'];
    const currentMonthName = MONTH_NAMES_ES[currentMonthIdx];

    let hIdx = -1, cCed = -1, cDias = -1, cAnio = -1, cMes = -1;
    for (let i = 0; i < Math.min(rawData.length, 15); i++) {
      const r = rawData[i];
      if (!r || !Array.isArray(r)) continue;
      const idxCed = r.findIndex(c => String(c||'').toUpperCase().includes('CEDULA') || String(c||'').toUpperCase().includes('IDENTIF'));
      const idxDias = r.findIndex(c => String(c||'').toUpperCase().includes('DIAS'));
      const idxMes = r.findIndex(c => String(c||'').toUpperCase().trim() === 'MES');
      const idxAnio = r.findIndex(c => {
        const v = String(c||'').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        return v === 'ANO' || v === 'A\u00d1O';
      });
      if (idxCed !== -1 && idxDias !== -1) {
        hIdx = i; cCed = idxCed; cDias = idxDias; cAnio = idxAnio; cMes = idxMes;
        break;
      }
    }

    if (hIdx !== -1) {
      const processedCedulas = new Set();
      const dataRows = rawData.slice(hIdx + 1);
      dataRows.forEach(row => {
        if (!row || row.length <= Math.max(cCed, cDias)) return;
        const cedula = String(row[cCed] || '').replace(/[^0-9]/g, '');
        const dias = parseInt(String(row[cDias] || '').replace(/,/g, '')) || 0;
        const anioVal = cAnio !== -1 ? parseInt(String(row[cAnio] || '').trim()) : currentYear;
        const mesVal = cMes !== -1 ? String(row[cMes] || '').toUpperCase().trim() : '';

        if (cedula && dias > 15 && anioVal === currentYear) {
          if (processedCedulas.has(cedula)) return;
          processedCedulas.add(cedula);

          const followUps = followUpData[cedula];
          let isRealizado = false;
          if (followUps && followUps.length > 0) {
            const latest = [...followUps].sort((a,b) => (new Date(a['Fecha Seguimiento'] || a['FECHA'] || 0)) - (new Date(b['Fecha Seguimiento'] || b['FECHA'] || 0)))[0];
            const estado = String(latest['Estado Caso'] || latest['ESTADO'] || '').toLowerCase();
            if (estado === 'recovered' || estado === 'recuperado' || estado === 'finalizado') isRealizado = true;
          }

          if (isRealizado) {
            totalRealizadosAnio++;
            // 📦1130 · El mes sale del TEXTO de la celda (nunca de new Date()).
            const idxMes = mesVal ? MONTH_NAMES_ES.findIndex(m => m === mesVal || mesVal.startsWith(m)) : -1;
            if (idxMes !== -1) mensual[idxMes]++;
          } else totalPendientesAnio++;
          if (mesVal === currentMonthName) {
            if (isRealizado) totalRealizadosMes++; else totalPendientesMes++;
          }
        }
      });
    }

    return {
      totalAnio: totalPendientesAnio, realizadosAnio: totalRealizadosAnio,
      totalMes: totalPendientesMes, realizadosMes: totalRealizadosMes,
      year: currentYear, mes: currentMonthName,
      // 📦1130 · Serie de 12 meses para la curva del home de Salud.
      mensual: mensual
    };
  });

  return { success: true, data: resultData };
});

// ==========================================================================
// Handler: Estadísticas de Accidentes (desde Registro Estadístico 3.2.3)
// ==========================================================================
ipcMain.handle('get-accidentes-stats', async (event, companyName) => {
  const emptyResult = { totalYear: 0, mesActual: 0, year: new Date().getFullYear(), mes: '---', mensual: Array(12).fill(0) };

  try {
    const configData = await fsp.readFile(configPath, 'utf8').catch(() => '{}');
    const config = JSON.parse(configData);

    const normalizedInput = (companyName || '').toLowerCase();
    const companyKey = Object.keys(config.companyPaths || {}).find(
      key => key.toLowerCase() === normalizedInput
    );
    const companyConfig = companyKey ? config.companyPaths[companyKey] : null;

    if (!companyConfig || !companyConfig.root) {
      return { success: true, data: emptyResult };
    }

    const gestionSaludDir = path.join(companyConfig.root, '3. Gestión de la Salud');
    let gestionEntries;
    try {
      gestionEntries = await fsp.readdir(gestionSaludDir);
    } catch (err) {
      if (err.code === 'ENOENT') return { success: true, data: emptyResult };
      throw err;
    }

    const registro323Folder = gestionEntries.find(f => f.startsWith('3.2.3'));
    if (!registro323Folder) {
      return { success: true, data: emptyResult };
    }

    const submoduleDir = path.join(gestionSaludDir, registro323Folder);
    let entries;
    try {
      entries = await fsp.readdir(submoduleDir);
    } catch (err) {
      if (err.code === 'ENOENT') return { success: true, data: emptyResult };
      throw err;
    }

    const excelFile = entries.find(f => f.toLowerCase().endsWith('.xlsx') && !f.startsWith('~$'));
    if (!excelFile) {
      return { success: true, data: emptyResult };
    }

    const filePath = path.join(submoduleDir, excelFile);

    const cacheKey = `accidentes_${companyName.toUpperCase()}`;

    const resultData = await getCachedStats(cacheKey, [filePath], async () => {
      try {
        const workbook = xlsx.readFile(filePath);
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const rawData = xlsx.utils.sheet_to_json(worksheet, { header: 1, defval: '' });

        let headerRowIdx = -1;
        for (let i = 0; i < Math.min(10, rawData.length); i++) {
          const row = rawData[i];
          if (row && row.some(c => {
            const s = String(c).trim().toLowerCase();
            return s === 'ciudad' || s === 'año' || s === 'evento';
          })) {
            headerRowIdx = i;
            break;
          }
        }
        if (headerRowIdx === -1) headerRowIdx = 0;

        const headers = rawData[headerRowIdx].map(h => String(h).trim().replace(/\r\n|\r|\n/g, ''));
        const idx = (name) => headers.findIndex(h => h.toLowerCase() === name.toLowerCase());

        const iAnio = idx('Año');
        const iFecha = idx('Fecha del incidente');
        const iMes = idx('Mes');
        const iEvento = idx('Evento');

        const MESES_MAP = {
          'enero':0,'febrero':1,'marzo':2,'abril':3,'mayo':4,'junio':5,
          'julio':6,'agosto':7,'septiembre':8,'octubre':9,'noviembre':10,'diciembre':11,
          'ene':0,'feb':1,'mar':2,'abr':3,'may':4,'jun':5,
          'jul':6,'ago':7,'sep':8,'oct':9,'nov':10,'dic':11
        };

        const currentYear = new Date().getFullYear();
        const currentMonth = new Date().getMonth();
        const monthNames = ['ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE'];

        const monthlyCount = Array(12).fill(0);
        let totalCount = 0;
        let monthCount = 0;

        for (let r = headerRowIdx + 1; r < rawData.length; r++) {
          const row = rawData[r];
          if (!row) continue;

          const anio = parseInt(row[iAnio]);
          if (!anio || anio !== currentYear) continue;

          const evento = String(row[iEvento] || '').trim().toLowerCase();
          if (evento !== 'at') continue;

          let mesIdx = -1;

          const fechaVal = row[iFecha];
          if (fechaVal) {
            let fecha = null;
            if (typeof fechaVal === 'number') {
              const d = xlsx.SSF.parse_date_code(fechaVal);
              fecha = new Date(d.y, d.m - 1, d.d);
            } else {
              fecha = new Date(fechaVal);
            }
            if (fecha && !isNaN(fecha.getTime())) {
              mesIdx = fecha.getMonth();
            }
          }

          if (mesIdx === -1 && iMes >= 0) {
            const mesLabel = String(row[iMes] || '').trim().toLowerCase();
            mesIdx = MESES_MAP[mesLabel];
          }

          if (mesIdx >= 0 && mesIdx < 12) {
            monthlyCount[mesIdx]++;
            totalCount++;
            if (mesIdx === currentMonth) monthCount++;
          }
        }

        return {
          totalYear: totalCount,
          mesActual: monthCount,
          year: currentYear,
          mes: monthNames[currentMonth],
          mensual: monthlyCount
        };
      } catch (err) {
        console.error('[ACCIDENTES] Error calculando:', err);
        return { totalYear: 0, mesActual: 0, year: new Date().getFullYear(), mes: 'ERROR', mensual: Array(12).fill(0) };
      }
    });

    return { success: true, data: resultData };
  } catch (err) {
    console.error('[ACCIDENTES] Error resolviendo ruta:', err);
    return { success: true, data: emptyResult };
  }
});

// ==========================================================================
// Handler: Estadísticas de Exámenes Médicos (Optimizado con Caché)
// ==========================================================================
ipcMain.handle('get-examenes-stats', async (event, companyName) => {
  const examenesFiles = {
    "TEMPOACTIVA": "G:\\Mi unidad\\2. Trabajo\\1. SG-SST\\2. Temporales Comfa\\1. Tempoactiva Est SAS\\3. Gestión de la Salud\\3.1.4 Evaluaciones médicas\\GI-FO-010 CONTROL DE EVALUACIONES MEDICAS OCUPACIONALES.xlsx",
    "TEMPOSUM": "G:\\Mi unidad\\2. Trabajo\\1. SG-SST\\2. Temporales Comfa\\2. Temposum Est SAS\\3. Gestión de la Salud\\3.1.4 Evaluaciones médicas\\GI-FO-010 CONTROL DE EVALUACIONES MEDICAS OCUPACIONALES.xlsx",
    "ASEPLUS": "G:\\Mi unidad\\2. Trabajo\\1. SG-SST\\2. Temporales Comfa\\3. Aseplus\\3. Gestión de la Salud\\3.1.4 Evaluaciones médicas\\PI-FO-010 CONTROL DE EVALUACIONES MEDICAS OCUPACIONALES (ASEPLUS).xlsx",
    "ASEL": "G:\\Mi unidad\\2. Trabajo\\1. SG-SST\\19. Asel S.A.S\\3. Gestión de la Salud\\3.1.4 Evaluaciones médicas\\A-FR-17 Control Exámenes Médicos.xlsx"
  };

  const filePath = examenesFiles[companyName.toUpperCase()];
  if (!filePath || !fs.existsSync(filePath)) {
    // 📦1130 · `mensual`: serie de 12 meses para la curva del home de Salud.
    return { success: true, data: { totalYear: 0, mesActual: 0, year: new Date().getFullYear(), mes: '---', mensual: Array(12).fill(0) } };
  }

  const cacheKey = `examenes_${companyName.toUpperCase()}`;
  
  const resultData = await getCachedStats(cacheKey, [filePath], async () => {
    try {
      const workbook = xlsx.readFile(filePath);
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const rawData = xlsx.utils.sheet_to_json(worksheet, { header: 1, defval: '' });

      let headerRowIdx = -1, colFecha = -1;
      for (let i = 0; i < Math.min(rawData.length, 20); i++) {
        const row = rawData[i];
        if (!Array.isArray(row)) continue;
        const fIdx = row.findIndex(c => String(c || '').toUpperCase().includes('FECHA') && (String(c || '').toUpperCase().includes('REALIZA') || String(c || '').toUpperCase().includes('EXAMEN')));
        if (fIdx !== -1) {
          headerRowIdx = i; colFecha = fIdx;
          break;
        }
      }
      if (headerRowIdx === -1) { colFecha = 2; headerRowIdx = 0; }

      const dataRows = rawData.slice(headerRowIdx + 1);
      const today = new Date();
      const currentYear = today.getFullYear();
      const currentMonth = today.getMonth();
      const monthNames = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];

      let totalCount = 0;
      let monthCount = 0;
      // 📦1130 · Serie de 12 meses (examenes con fecha en el año en curso).
      const mensual = new Array(12).fill(0);

      dataRows.forEach(row => {
        if (!row || row.length <= colFecha || !row[colFecha]) return;
        
        let fecha = null;
        const val = row[colFecha];
        if (typeof val === 'number') {
          fecha = xlsx.SSF.parse_date_code(val);
          fecha = new Date(fecha.y, fecha.m - 1, fecha.d);
        } else {
          fecha = new Date(val);
        }

        if (fecha && !isNaN(fecha.getTime())) {
          if (fecha.getFullYear() === currentYear) {
            totalCount++;
            mensual[fecha.getMonth()]++;
            if (fecha.getMonth() === currentMonth) {
              monthCount++;
            }
          }
        }
      });

      return {
        totalYear: totalCount,
        mesActual: monthCount,
        year: currentYear,
        mes: monthNames[currentMonth],
        mensual: mensual
      };
    } catch (err) {
      console.error('[EXAMENES] Error calculando:', err);
      return { totalYear: 0, mesActual: 0, year: new Date().getFullYear(), mes: 'ERROR', mensual: Array(12).fill(0) };
    }
  });

  return { success: true, data: resultData };
});

// ═══════════════════════════════════════════════════════════
// HANDLERS IPC - REMISIONES MÉDICAS (Submódulo 3.1.6)
// ═══════════════════════════════════════════════════════════

// ── Handler: select-pdf-file ──────────────────────────────
ipcMain.handle('select-pdf-file', async (event) => {
  sendLog(`[REMISION-PDF] Abriendo diálogo de selección de PDF...`);
  
  try {
    const result = await dialog.showOpenDialog({
      title: 'Seleccionar PDF de Remisión Médica',
      filters: [
        { name: 'Archivos PDF', extensions: ['pdf'] }
      ],
      properties: ['openFile'],
      buttonLabel: 'Seleccionar'
    });

    if (result.canceled || result.filePaths.length === 0) {
      sendLog(`[REMISION-PDF] Selección cancelada por el usuario`);
      return null;
    }

    const selectedPath = result.filePaths[0];
    sendLog(`[REMISION-PDF] Archivo seleccionado: ${selectedPath}`);
    return selectedPath;

  } catch (error) {
    sendLog(`[REMISION-PDF] Error al seleccionar archivo: ${error.message}`, 'ERROR');
    throw error;
  }
});

// ── Handler: process-remision-pdf ─────────────────────────
ipcMain.handle('process-remision-pdf', async (event, pdfPath) => {
  sendLog(`[REMISION-PDF] Procesando PDF: ${pdfPath}`);
  
  try {
    // Verificar que el archivo existe
    if (!fs.existsSync(pdfPath)) {
      return {
        success: false,
        error: `El archivo PDF no existe: ${pdfPath}`
      };
    }

    // Importar RemisionUtils para extracción de datos
    const RemisionUtils = require('./utils/remisionUtils.js');
    const remisionUtils = new RemisionUtils();

    // Extraer texto del PDF
    sendLog(`[REMISION-PDF] Extrayendo texto del PDF...`);
    const text = await remisionUtils.extractTextFromPDF(pdfPath);
    
    // Extraer datos estructurados del texto
    sendLog(`[REMISION-PDF] Extrayendo datos estructurados...`);
    const extractedData = remisionUtils.extractDataFromText(text, pdfPath);
    
    // Validar datos críticos
    const isValid = remisionUtils.validateCriticalData(extractedData);
    
    if (!isValid) {
      /* 📦1164 — el error era el mismo para cualquier PDF: el owner no
         sabía si faltaba la cédula o la fecha de atención. Ahora dice
         qué campo no se pudo leer. */
      const faltan = remisionUtils.camposCriticosFaltantes(extractedData);
      sendLog(`[REMISION-PDF] Validación de datos críticos falló: ${faltan.join(', ')}`, 'WARN');
      return {
        success: false,
        error: `Los datos extraídos no son válidos${faltan.length ? ': falta ' + faltan.join(' y ') : ''}. Verifique el PDF.`,
        data: extractedData
      };
    }

    sendLog(`[REMISION-PDF] Datos extraídos exitosamente: ${Object.keys(extractedData).length} campos`);
    
    return {
      success: true,
      data: extractedData
    };

  } catch (error) {
    sendLog(`[REMISION-PDF] Error crítico al procesar PDF: ${error.message}`, 'ERROR');
    return {
      success: false,
      error: error.message
    };
  }
});

// ── Handler: generate-remision-document ───────────────────
ipcMain.handle('generate-remision-document', async (event, extractedData, empresa) => {
  sendLog(`[REMISION-DOC] Generando documento Word para empresa: ${empresa}`);

  try {
    if (!extractedData || Object.keys(extractedData).length === 0) {
      return { success: false, error: 'No hay datos extraídos para generar el documento' };
    }

    // Agregar empresa a los datos para uso posterior
    extractedData['Afiliación'] = empresa;
    extractedData['Empresa'] = empresa;

    // Forzar afiliación según empresa seleccionada (como Python)
    const RemisionUtils = require('./utils/remisionUtils.js');
    const remisionUtils = new RemisionUtils();
    remisionUtils.forceAfiliacion(extractedData, empresa);

    // Cargar configuración para obtener rutas
    const configData = await fsp.readFile(configPath, 'utf8').catch(() => '{}');
    const config = JSON.parse(configData);

    let basePath = null;
    if (config.companyPaths && config.companyPaths[empresa]) {
      basePath = config.companyPaths[empresa].root || config.companyPaths[empresa].ruta_base;
    }
    if (!basePath) {
      return { success: false, error: `No se encontró ruta base para la empresa "${empresa}"` };
    }

    // Buscar plantilla y directorio de salida
    const plantillaNombre = 'GI-OD-007 REMISION A EPS.docx';
    const templatePath = await findFileRecursive(basePath, plantillaNombre);

    if (!templatePath) {
      sendLog(`[REMISION-DOC] Plantilla no encontrada: ${plantillaNombre}`, 'WARN');
      return { success: false, error: `Plantilla no encontrada: ${plantillaNombre}` };
    }

    // Directorio de salida: buscar o crear carpeta de remisiones
    const remisionesDir = await findFileRecursive(basePath, '3.1.6.1. Remisiones EPS')
                       || await findFileRecursive(basePath, '3.1.6.1 Remisiones EPS')
                       || await findFileRecursive(basePath, 'Remisiones EPS')
                       || path.join(basePath, 'Remisiones y Recomendaciones Médicas');

    if (!fs.existsSync(remisionesDir)) {
      sendLog(`[REMISION-DOC] Creando directorio: ${remisionesDir}`);
      await fsp.mkdir(remisionesDir, { recursive: true });
    }

    // Buscar archivo de control
    const controlFileName = 'GI-FO-012 CONTROL DE REMISIONES.xlsx';
    const controlPath = await findFileRecursive(basePath, controlFileName);

    sendLog(`[REMISION-DOC] Plantilla: ${templatePath}`);
    sendLog(`[REMISION-DOC] Directorio salida: ${remisionesDir}`);
    sendLog(`[REMISION-DOC] Control: ${controlPath || 'No encontrado'}`);

    // Generar documento Word + actualizar control
    const result = await remisionUtils.generateRemisionDocument(
      extractedData, templatePath, remisionesDir, controlPath
    );

    if (result.success) {
      sendLog(`[REMISION-DOC] Documento generado: ${result.documentPath}`);
      if (result.controlUpdated) {
        sendLog(`[REMISION-DOC] Control actualizado: ${result.controlPath}`);
      } else if (result.controlWarning) {
        sendLog(`[REMISION-DOC] ⚠ ADVERTENCIA: ${result.controlWarning}`, 'WARN');
      }
    } else {
      sendLog(`[REMISION-DOC] Error: ${result.error}`, 'ERROR');
    }

    return result;

  } catch (error) {
    sendLog(`[REMISION-DOC] Error crítico al generar documento: ${error.message}`, 'ERROR');
    return { success: false, error: error.message };
  }
});

// ── Handler: get-contact-info ─────────────────────────────
ipcMain.handle('get-contact-info', async (event, cedula, empresa) => {
  try {
    const ContactFinder = require('./utils/contactUtils');
    const contactFinder = new ContactFinder();
    const { telefono, email } = contactFinder.obtenerContacto(cedula, empresa);
    
    return { success: true, telefono, email };
  } catch (error) {
    sendLog(`[CONTACT-INFO] Error: ${error.message}`, 'ERROR');
    return { success: false, error: error.message };
  }
});

// ── Handler: send-remision-by-whatsapp ────────────────────
ipcMain.handle('send-remision-by-whatsapp', async (event, docPath, extractedData, empresa) => {
  try {
    sendLog('[REMISION-WHATSAPP] Preparando envío por WhatsApp...', 'INFO');

    if (!docPath || !fs.existsSync(docPath)) {
      return { success: false, error: 'El documento no existe o no es accesible' };
    }

    // Obtener cédula y nombre
    const cedula = extractedData['No. Identificación'] || extractedData['Cédula'] || 'N/A';
    const nombre = extractedData['Nombre Completo'] || extractedData['Nombre'] || 'N/A';

    // Buscar contacto del trabajador
    const ContactFinder = require('./utils/contactUtils');
    const contactFinder = new ContactFinder();
    const { telefono } = contactFinder.obtenerContacto(cedula, empresa);

    if (!telefono) {
      sendLog(`[REMISION-WHATSAPP] Teléfono no encontrado para cédula: ${cedula}`, 'WARN');
      return { success: false, error: `No se encontró teléfono para cédula ${cedula}` };
    }

    // Construir mensaje
    const WhatsAppSender = require('./utils/whatsappSender');
    const whatsappSender = new WhatsAppSender();
    const message = whatsappSender.buildRemisionMessage(extractedData);

    // Enviar WhatsApp
    sendLog(`[REMISION-WHATSAPP] Enviando a: ${telefono}`, 'INFO');
    const result = whatsappSender.sendMessage({
      phoneNumber: telefono,
      message: message,
      filePath: docPath
    });

    if (result.success) {
      sendLog(`[REMISION-WHATSAPP] WhatsApp Web abierto correctamente`, 'INFO');
      return { success: true, message: 'WhatsApp preparado correctamente' };
    } else {
      sendLog(`[REMISION-WHATSAPP] Error: ${result.error}`, 'ERROR');
      return { success: false, error: result.error };
    }

  } catch (error) {
    sendLog(`[REMISION-WHATSAPP] Error crítico: ${error.message}`, 'ERROR');
    return { success: false, error: error.message };
  }
});

// ── Handler: send-remision-by-email ───────────────────────
ipcMain.handle('send-remision-by-email', async (event, docPath, extractedData, empresa) => {
  try {
    sendLog('[REMISION-EMAIL] Preparando envío por correo...', 'INFO');

    if (!docPath || !fs.existsSync(docPath)) {
      return { success: false, error: 'El documento no existe o no es accesible' };
    }

    // Obtener datos
    const cedula = extractedData['No. Identificación'] || extractedData['Cédula'] || 'N/A';
    const nombre = extractedData['Nombre Completo'] || extractedData['Nombre'] || 'N/A';
    const fecha = extractedData['Fecha de Atención'] || extractedData['Fecha'] || 'N/A';

    // Buscar contacto del trabajador
    const ContactFinder = require('./utils/contactUtils');
    const contactFinder = new ContactFinder();
    const { email } = contactFinder.obtenerContacto(cedula, empresa);

    if (!email) {
      sendLog(`[REMISION-EMAIL] Email no encontrado para cédula: ${cedula}`, 'WARN');
      return { success: false, error: `No se encontró email para cédula ${cedula}` };
    }

    // Enviar correo
    const EmailSender = require('./utils/emailSender');
    const emailSender = new EmailSender(empresa);

    sendLog(`[REMISION-EMAIL] Enviando a: ${email}`, 'INFO');
    const result = await emailSender.enviarCorreo({
      destinatario: email,
      nombre: nombre,
      fechaAtencion: fecha,
      archivoAdjunto: docPath
    });

    if (result.success) {
      sendLog(`[REMISION-EMAIL] Correo enviado exitosamente a ${email}`, 'INFO');
      return { success: true, message: result.message, messageId: result.messageId };
    } else {
      sendLog(`[REMISION-EMAIL] Error: ${result.error}`, 'ERROR');
      return { success: false, error: result.error };
    }

  } catch (error) {
    // 📦931 — El `detalle` (que puede mencionar el nombre de la variable de
    // entorno que falta) va SOLO al log. El `error.message` es lo que ve el
    // usuario final, y ese mensaje no puede hablar de `.env`.
    sendLog(`[REMISION-EMAIL] Error crítico: ${error.detalle || error.message}`, 'ERROR');
    return { success: false, error: error.message };
  }
});

// =============================================================================
// Handler: Frecuencia de la Accidentalidad (Submódulo 3.3.1)
// =============================================================================

var _indicadoresRutas = {};

function _setRuta(submodulo, rutaIndicadores, rutaCaracterizacion, companyRoot, year) {
  _indicadoresRutas[submodulo] = { indicadores: rutaIndicadores, caracterizacion: rutaCaracterizacion || null, companyRoot: companyRoot || null, year: year || null };
}

function _getRuta(submodulo) {
  return _indicadoresRutas[submodulo] || null;
}

// Configurar rutas de archivos Excel para una empresa específica
ipcMain.handle('frecuencia-accidentalidad:configurar-rutas', async (event, companyName, year) => {
  console.log('[FrecuenciaAccidentalidad][MAIN] ===== HANDLER CALLED =====');
  console.log('[FrecuenciaAccidentalidad][MAIN] companyName recibido:', companyName);
  
  try {
    const configData = await fsp.readFile(configPath, 'utf8').catch(() => '{}');
    const config = JSON.parse(configData);
    console.log('[FrecuenciaAccidentalidad][MAIN] config cargada, companyPaths:', Object.keys(config.companyPaths || {}));

    const normalizedInput = (companyName || '').toLowerCase();
    const companyKey = Object.keys(config.companyPaths || {}).find(
      key => key.toLowerCase() === normalizedInput
    );
    console.log('[FrecuenciaAccidentalidad][MAIN] companyKey encontrado:', companyKey);
    
    const companyConfig = companyKey ? config.companyPaths[companyKey] : null;
    console.log('[FrecuenciaAccidentalidad][MAIN] companyConfig:', companyConfig ? 'EXISTS' : 'NULL');
    console.log('[FrecuenciaAccidentalidad][MAIN] companyConfig.root:', companyConfig && companyConfig.root);
    console.log('[FrecuenciaAccidentalidad][MAIN] companyConfig.structure:', companyConfig && companyConfig.structure ? 'EXISTS' : 'NULL');

    if (!companyConfig || !companyConfig.root) {
      console.log('[FrecuenciaAccidentalidad][MAIN] ERROR: Empresa no encontrada');
      return { 
        success: false, 
        error: { 
          code: 'COMPANY_NOT_FOUND', 
          message: `Empresa "${companyName}" no encontrada` 
        } 
      };
    }

    if (!companyConfig.structure?.structure) {
      console.log('[FrecuenciaAccidentalidad][MAIN] ERROR: No tiene estructura mapeada');
      return { 
        success: false, 
        error: { 
          code: 'NO_STRUCTURE', 
          message: `Empresa "${companyName}" no tiene estructura mapeada` 
        } 
      };
    }

    const rootStructure = companyConfig.structure.structure;
    console.log('[FrecuenciaAccidentalidad][MAIN] rootStructure.subdirectories:', Object.keys(rootStructure.subdirectories || {}));

    // Función auxiliar: Buscar carpeta de forma flexible
    function findDirFlexible(subdirs, target) {
      if (!subdirs) return null;
      
      const normalizedTarget = target
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim();

      for (const [key, value] of Object.entries(subdirs)) {
        const normalizedKey = key
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/\s+/g, ' ')
          .trim();

        if (normalizedKey === normalizedTarget) {
          return value;
        }
      }
      return null;
    }

    // Buscar carpeta de indicadores - probar múltiples ubicaciones
    var indicadoresPath = null;
    
    // Lista de ubicaciones donde puede estar el archivo
    var ubicacionesAPrueba = [
      { modulo: "3. Gestion de la Salud", submodulo: "3.3.1 Frecuencia de la Accidentalidad" },
      { modulo: "3. Gestion de la Salud", submodulo: "3.2.3 Frecuencia de la Accidentalidad" },
      { modulo: "6. Verificacion", submodulo: "6.1.1 Definicion de indicadores" },
      { modulo: "6. Verificación", submodulo: "6.1.1 Definición de indicadores" },
    ];
    
    console.log('[FrecuenciaAccidentalidad][MAIN] Probando ubicaciones para indicadores...');
    console.log('[FrecuenciaAccidentalidad][MAIN] Subdirectorios	root:', Object.keys(rootStructure.subdirectories || {}));
    
    for (var i = 0; i < ubicacionesAPrueba.length; i++) {
      var loc = ubicacionesAPrueba[i];
      console.log('[FrecuenciaAccidentalidad][MAIN] Probando:', loc.modulo, '->', loc.submodulo);
      
      var modulo = findDirFlexible(rootStructure.subdirectories, loc.modulo);
      if (modulo && modulo.subdirectories) {
        var submodulo = findDirFlexible(modulo.subdirectories, loc.submodulo);
        if (submodulo) {
          indicadoresPath = submodulo;
          console.log('[FrecuenciaAccidentalidad][MAIN] ENCONTRADO en:', loc.modulo, '->', loc.submodulo);
          break;
        }
      }
    }

    if (!indicadoresPath) {
      console.log('[FrecuenciaAccidentalidad][MAIN] ERROR: No se encontró carpeta de indicadores');
      console.log('[FrecuenciaAccidentalidad][MAIN] Intentando buscar cualquier carpeta con "indicadores" o "frecuencia"...');
      
      // Búsqueda dinámica - buscar cualquier carpeta que contenga "indicadores" o similar
      for (var key in rootStructure.subdirectories) {
        if (key.toLowerCase().includes('indicador') || key.toLowerCase().includes('frecuencia')) {
          indicadoresPath = rootStructure.subdirectories[key];
          console.log('[FrecuenciaAccidentalidad][MAIN] Encontrado por búsqueda dinámica:', key);
          break;
        }
      }
    }

    if (!indicadoresPath) {
      return { 
        success: false, 
        error: { 
          code: 'SUBMODULE_NOT_FOUND', 
          message: 'No se encontró carpeta de indicadores' 
        } 
      };
    }

    console.log('[FrecuenciaAccidentalidad][MAIN] indicadoresPath.path:', indicadoresPath.path);
    console.log('[FrecuenciaAccidentalidad][MAIN] Llamando a excelBridge.configurarRutasConRuta()...');
    
const rutas = excelBridge.configurarRutasConRuta(indicadoresPath.path, year);
console.log('[FrecuenciaAccidentalidad][MAIN] rutas result:', rutas);
console.log('[FrecuenciaAccidentalidad][MAIN] rutas.indicadores:', rutas.indicadores);
console.log('[FrecuenciaAccidentalidad][MAIN] rutas.caracterizacion:', rutas.caracterizacion);

_setRuta('frecuencia', rutas.indicadores, rutas.caracterizacion);

return {
success: true,
data: {
indicadores: rutas.indicadores ? path.basename(rutas.indicadores) : null,
caracterizacion: rutas.caracterizacion ? path.basename(rutas.caracterizacion) : null,
selectedFile: rutas.selectedFile,
availableFiles: rutas.availableFiles
        }
      };
  } catch (error) {
    console.error('[FrecuenciaAccidentalidad][MAIN] EXCEPTION:', error.message);
    console.error('[FrecuenciaAccidentalidad][MAIN] STACK:', error.stack);
    return { 
      success: false, 
      error: { 
        code: 'CONFIG_ERROR', 
        message: error.message 
      } 
    };
  }
});

// Leer indicadores desde Excel de origen
ipcMain.handle('frecuencia-accidentalidad:leer-indicadores', async () => {
try {
var rutas = _getRuta('frecuencia');
return await excelBridge.leerIndicadores(rutas && rutas.indicadores);
  } catch (error) {
    console.error('[FrecuenciaAccidentalidad] Error leyendo indicadores:', error);
    return { 
      success: false, 
      error: { 
        code: 'EXCEL_READ_ERROR', 
        message: error.message 
      } 
    };
  }
});

// Leer caracterización desde Excel de origen
ipcMain.handle('frecuencia-accidentalidad:leer-caracterizacion', async () => {
try {
var rutas = _getRuta('frecuencia');
return await excelBridge.leerCaracterizacion(rutas && rutas.caracterizacion);
  } catch (error) {
    console.error('[FrecuenciaAccidentalidad] Error leyendo caracterización:', error);
    return { 
      success: false, 
      error: { 
        code: 'EXCEL_READ_ERROR', 
        message: error.message 
      } 
    };
  }
});

// Contar AT por mes desde Registro Estadístico 3.2.3 (auto-fill)
ipcMain.handle('frecuencia-accidentalidad:contar-at-por-mes', async (event, year, companyName) => {
  try {
    // Buscar el Excel de 3.2.3 (Registro Estadístico)
    const configData = await fsp.readFile(configPath, 'utf8').catch(() => '{}');
    const config = JSON.parse(configData);
    const normalizedInput = (companyName || '').toLowerCase();
    const companyKey = Object.keys(config.companyPaths || {}).find(
      key => key.toLowerCase() === normalizedInput
    );
    const companyConfig = companyKey ? config.companyPaths[companyKey] : null;

    var rutaRegistro = null;
    if (companyConfig && companyConfig.root) {
      try {
        const gsDir = path.join(companyConfig.root, '3. Gestión de la Salud');
        const gsEntries = await fsp.readdir(gsDir);
        const folder323 = gsEntries.find(function(f) { return f.startsWith('3.2.3'); });
        if (folder323) {
          const subDir = path.join(gsDir, folder323);
          const subEntries = await fsp.readdir(subDir);
          const xlsxFile = subEntries.find(function(f) {
            return f.toLowerCase().endsWith('.xlsx') && !f.startsWith('~$');
          });
          if (xlsxFile) rutaRegistro = path.join(subDir, xlsxFile);
        }
      } catch (e) {
        console.warn('[FrecuenciaAccidentalidad] Error buscando 3.2.3:', e.message);
      }
    }

    console.log('[FrecuenciaAccidentalidad] Ruta registro 3.2.3:', rutaRegistro);
    return await excelBridge.contarATPorMes(year, rutaRegistro);
  } catch (error) {
    console.error('[FrecuenciaAccidentalidad] Error contando AT por mes:', error);
    return {
      success: false,
      error: {
        code: 'EXCEL_READ_ERROR',
        message: error.message
      }
    };
  }
});

// Leer meta de Objetivos SST para frecuencia
ipcMain.handle('frecuencia-accidentalidad:leer-meta-objetivo', async (event, companyName) => {
  try {
    const configData = await fsp.readFile(configPath, 'utf8').catch(() => '{}');
    const config = JSON.parse(configData);
    const normalizedInput = (companyName || '').toLowerCase();
    const companyKey = Object.keys(config.companyPaths || {}).find(
      key => key.toLowerCase() === normalizedInput
    );
    const companyConfig = companyKey ? config.companyPaths[companyKey] : null;

    if (!companyConfig || !companyConfig.root) {
      return { success: true, data: null };
    }

    // Buscar carpeta "2. Gestión Integral del SG-SST" → "2.2.1 Objetivos SST"
    var rutaObjetivos = null;
    try {
      const giDir = path.join(companyConfig.root, '2. Gestión Integral del SG-SST');
      const giEntries = await fsp.readdir(giDir);
      const folder221 = giEntries.find(function(f) { return f.startsWith('2.2.1'); });
      if (folder221) {
        const subDir = path.join(giDir, folder221);
        const subEntries = await fsp.readdir(subDir);
        const xlsxFile = subEntries.find(function(f) {
          return f.toLowerCase().endsWith('.xlsx') && !f.startsWith('~$');
        });
        if (xlsxFile) rutaObjetivos = path.join(subDir, xlsxFile);
      }
    } catch (e) {
      console.warn('[FrecuenciaAccidentalidad] Error buscando 2.2.1:', e.message);
    }

    if (!rutaObjetivos) {
      console.log('[FrecuenciaAccidentalidad] No se encontró Excel de objetivos');
      return { success: true, data: null };
    }

    console.log('[FrecuenciaAccidentalidad] Leyendo meta desde:', rutaObjetivos);

    let XLSX;
    try {
      XLSX = require('xlsx');
    } catch (e) {
      console.warn('[FrecuenciaAccidentalidad] xlsx no disponible:', e.message);
      return { success: false, error: { code: 'XLSX_NOT_AVAILABLE', message: 'xlsx module not available' } };
    }
    if (!XLSX) {
      return { success: false, error: { code: 'XLSX_NOT_AVAILABLE', message: 'xlsx module not available' } };
    }
    const wb = XLSX.readFile(rutaObjetivos);
    const ws = wb.Sheets[wb.SheetNames[0]];
    if (!ws) return { success: true, data: null };

    const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
    if (rows.length < 2) return { success: true, data: null };

    // Buscar fila donde Col C contenga "frecuencia" y "accidentalidad"
    var metaFrecuencia = null;
    var metaTextoFrecuencia = '';
    var formulaFrecuencia = '';

    for (var r = 0; r < rows.length; r++) {
      var colC = String(rows[r][2] || '').trim().toLowerCase();
      if (colC.indexOf('frecuencia') >= 0 && colC.indexOf('accidentalidad') >= 0) {
        var metaRaw = String(rows[r][4] || '').trim();
        formulaFrecuencia = String(rows[r][3] || '').trim();
        metaTextoFrecuencia = metaRaw;

        // Parsear: extraer número de "<1", "< 1", "1.5", etc.
        var match = metaRaw.match(/[\d.]+/);
        if (match) {
          metaFrecuencia = parseFloat(match[0]);
        }
        console.log('[FrecuenciaAccidentalidad] Meta encontrada:', metaRaw, '→', metaFrecuencia);
        break;
      }
    }

    return {
      success: true,
      data: {
        meta: metaFrecuencia,
        metaTexto: metaTextoFrecuencia,
        formula: formulaFrecuencia,
        fuente: rutaObjetivos
      }
    };
  } catch (error) {
    console.error('[FrecuenciaAccidentalidad] Error leyendo meta objetivo:', error);
    return {
      success: false,
      error: {
        code: 'EXCEL_READ_ERROR',
        message: error.message
      }
    };
  }
});

// Escribir en Excel de origen
ipcMain.handle('frecuencia-accidentalidad:escribir-excel', async (event, mes, campos) => {
try {
var rutas = _getRuta('frecuencia');
return await excelBridge.escribirEnExcel(mes, campos, rutas && rutas.indicadores);
  } catch (error) {
    console.error('[FrecuenciaAccidentalidad] Error escribiendo en Excel:', error);
    return {
      success: false,
      error: {
        code: 'EXCEL_WRITE_ERROR',
        message: error.message
      }
    };
  }
});

// =============================================================================
// Severidad de la Accidentalidad - Handlers IPC (Submódulo 3.3.2)
// =============================================================================

// Configurar rutas de archivos Excel para una empresa específica
ipcMain.handle('severidad-accidentalidad:configurar-rutas', async (event, companyName, year) => {
  console.log('[SeveridadAccidentalidad][MAIN] ===== HANDLER CALLED =====');
  console.log('[SeveridadAccidentalidad][MAIN] companyName recibido:', companyName);

  try {
    const configData = await fsp.readFile(configPath, 'utf8').catch(() => '{}');
    const config = JSON.parse(configData);
    console.log('[SeveridadAccidentalidad][MAIN] config cargada, companyPaths:', Object.keys(config.companyPaths || {}));

    const normalizedInput = (companyName || '').toLowerCase();
    const companyKey = Object.keys(config.companyPaths || {}).find(
      key => key.toLowerCase() === normalizedInput
    );
    console.log('[SeveridadAccidentalidad][MAIN] companyKey encontrado:', companyKey);

    const companyConfig = companyKey ? config.companyPaths[companyKey] : null;
    console.log('[SeveridadAccidentalidad][MAIN] companyConfig:', companyConfig ? 'EXISTS' : 'NULL');

    if (!companyConfig || !companyConfig.root) {
      console.log('[SeveridadAccidentalidad][MAIN] ERROR: Empresa no encontrada');
      return {
        success: false,
        error: {
          code: 'COMPANY_NOT_FOUND',
          message: `Empresa "${companyName}" no encontrada`
        }
      };
    }

    if (!companyConfig.structure?.structure) {
      console.log('[SeveridadAccidentalidad][MAIN] ERROR: No tiene estructura mapeada');
      return {
        success: false,
        error: {
          code: 'NO_STRUCTURE',
          message: `Empresa "${companyName}" no tiene estructura mapeada`
        }
      };
    }

    const rootStructure = companyConfig.structure.structure;
    console.log('[SeveridadAccidentalidad][MAIN] rootStructure.subdirectories:', Object.keys(rootStructure.subdirectories || {}));

    function findDirFlexible(subdirs, target) {
      if (!subdirs) return null;

      const normalizedTarget = target
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim();

      for (const [key, value] of Object.entries(subdirs)) {
        const normalizedKey = key
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/\s+/g, ' ')
          .trim();

        if (normalizedKey === normalizedTarget) {
          return value;
        }
      }
      return null;
    }

    var indicadoresPath = null;

var ubicacionesAPrueba = [
  { modulo: "6. Verificacion", submodulo: "6.1.1 Definicion de indicadores" },
  { modulo: "6. Verificación", submodulo: "6.1.1 Definición de indicadores" },
  { modulo: "3. Gestion de la Salud", submodulo: "3.3.2 Severidad de la Accidentalidad" },
  { modulo: "3. Gestion de la Salud", submodulo: "3.3.1 Frecuencia de la Accidentalidad" },
];

    console.log('[SeveridadAccidentalidad][MAIN] Probando ubicaciones para indicadores...');

    for (var i = 0; i < ubicacionesAPrueba.length; i++) {
      var loc = ubicacionesAPrueba[i];
      console.log('[SeveridadAccidentalidad][MAIN] Probando:', loc.modulo, '->', loc.submodulo);

      var modulo = findDirFlexible(rootStructure.subdirectories, loc.modulo);
      if (modulo && modulo.subdirectories) {
        var submodulo = findDirFlexible(modulo.subdirectories, loc.submodulo);
        if (submodulo) {
          indicadoresPath = submodulo;
          console.log('[SeveridadAccidentalidad][MAIN] ENCONTRADO en:', loc.modulo, '->', loc.submodulo);
          break;
        }
      }
    }

    if (!indicadoresPath) {
      console.log('[SeveridadAccidentalidad][MAIN] ERROR: No se encontró carpeta de indicadores');
      console.log('[SeveridadAccidentalidad][MAIN] Intentando buscar cualquier carpeta con "indicadores" o "severidad"...');

      for (var key in rootStructure.subdirectories) {
        if (key.toLowerCase().includes('indicador') || key.toLowerCase().includes('severidad')) {
          indicadoresPath = rootStructure.subdirectories[key];
          console.log('[SeveridadAccidentalidad][MAIN] Encontrado por búsqueda dinámica:', key);
          break;
        }
      }
    }

    if (!indicadoresPath) {
      return {
        success: false,
        error: {
          code: 'SUBMODULE_NOT_FOUND',
          message: 'No se encontró carpeta de indicadores'
        }
      };
    }

    console.log('[SeveridadAccidentalidad][MAIN] indicadoresPath.path:', indicadoresPath.path);
    console.log('[SeveridadAccidentalidad][MAIN] Llamando a excelBridge.configurarRutasConRuta()...');

const rutas = excelBridge.configurarRutasConRuta(indicadoresPath.path, year);
console.log('[SeveridadAccidentalidad][MAIN] rutas result:', rutas);

_setRuta('severidad', rutas.indicadores, rutas.caracterizacion, companyConfig.root, year);

return {
        success: true,
        data: {
          indicadores: rutas.indicadores ? path.basename(rutas.indicadores) : null,
          caracterizacion: rutas.caracterizacion ? path.basename(rutas.caracterizacion) : null,
          selectedFile: rutas.selectedFile,
          availableFiles: rutas.availableFiles
        }
      };
  } catch (error) {
    console.error('[SeveridadAccidentalidad][MAIN] EXCEPTION:', error.message);
    console.error('[SeveridadAccidentalidad][MAIN] STACK:', error.stack);
    return {
      success: false,
      error: {
        code: 'CONFIG_ERROR',
        message: error.message
      }
    };
  }
});

// Leer indicadores desde Excel de origen
ipcMain.handle('severidad-accidentalidad:leer-indicadores', async () => {
try {
var rutas = _getRuta('severidad');
var result = await excelBridge.leerIndicadores(rutas && rutas.indicadores);

// Cargar diasCargados desde JSON si existe
if (result.success && result.data && result.data.severidadMensual) {
  var companyRoot = rutas && rutas.companyRoot;
  var year = rutas && rutas.year || new Date().getFullYear();
  if (companyRoot) {
    var jsonPath = path.join(companyRoot, 'severidad-data.json');
    if (fs.existsSync(jsonPath)) {
      try {
        var rawData = await fsp.readFile(jsonPath, 'utf8');
        var allData = JSON.parse(rawData);
        var yearData = allData[String(year)] || {};
        result.data.severidadMensual.forEach(function(row) {
          var mesData = yearData[String(row.mes)] || {};
          row.diasCargados = mesData.diasCargados || 0;
          row.indiceSeveridad = row.trabajadores > 0
            ? Math.round((((row.diasPerdidos + row.diasCargados) / row.trabajadores) * 100) * 10000) / 10000
            : 0;
        });
        console.log('[SeveridadAccidentalidad] diasCargados cargados desde JSON');
      } catch (jsonErr) {
        console.error('[SeveridadAccidentalidad] Error leyendo JSON diasCargados:', jsonErr);
      }
    }
  }
}

return result;
  } catch (error) {
    console.error('[SeveridadAccidentalidad] Error leyendo indicadores:', error);
    return {
      success: false,
      error: {
        code: 'EXCEL_READ_ERROR',
        message: error.message
      }
    };
  }
});

// Escribir en Excel de origen
ipcMain.handle('severidad-accidentalidad:escribir-excel', async (event, mes, campos) => {
try {
var rutas = _getRuta('severidad');

// Si solo tiene diasCargados, guardar en JSON (no en Excel)
if (campos && 'diasCargados' in campos && Object.keys(campos).length === 1) {
  var companyRoot = rutas && rutas.companyRoot;
  var year = rutas && rutas.year || new Date().getFullYear();
  if (!companyRoot) {
    return { success: false, error: { code: 'NO_COMPANY_ROOT', message: 'No se encontró ruta de empresa' } };
  }
  var jsonPath = path.join(companyRoot, 'severidad-data.json');
  var allData = {};
  if (fs.existsSync(jsonPath)) {
    var rawData = await fsp.readFile(jsonPath, 'utf8');
    allData = JSON.parse(rawData);
  }
  var yearStr = String(year);
  var mesStr = String(mes);
  if (!allData[yearStr]) allData[yearStr] = {};
  if (!allData[yearStr][mesStr]) allData[yearStr][mesStr] = {};
  allData[yearStr][mesStr].diasCargados = campos.diasCargados;
  await fsp.writeFile(jsonPath, JSON.stringify(allData, null, 2), 'utf8');
  console.log('[SeveridadAccidentalidad] Guardado diasCargados:', yearStr, mesStr, campos.diasCargados);
  return { success: true };
}

return await excelBridge.escribirEnExcel(mes, campos, rutas && rutas.indicadores);
  } catch (error) {
    console.error('[SeveridadAccidentalidad] Error escribiendo en Excel:', error);
    return {
      success: false,
      error: {
        code: 'EXCEL_WRITE_ERROR',
        message: error.message
      }
    };
  }
});

// =============================================================================
// Indicadores de Salud - Handler integral (Home Gestion de la Salud)
// Lee datos de submodulos 3.3.1, 3.3.2, 3.3.3 en una sola llamada
// =============================================================================
ipcMain.handle('get-indicadores-salud-stats', async (event, companyName) => {
  try {
    const currentYear = new Date().getFullYear();
    const configData = await fsp.readFile(configPath, 'utf8').catch(() => '{}');
const config = JSON.parse(configData);

const normalizedInput = (companyName || '').toLowerCase();
const companyKey = Object.keys(config.companyPaths || {}).find(
  key => key.toLowerCase() === normalizedInput
);

const companyConfig = companyKey ? config.companyPaths[companyKey] : null;

if (!companyConfig || !companyConfig.root) {
  return {
    success: false,
    error: {
      code: 'COMPANY_NOT_FOUND',
      message: `Empresa "${companyName}" no encontrada`
    }
  };
}

if (!companyConfig.structure?.structure) {
  return {
    success: false,
    error: {
      code: 'NO_STRUCTURE',
      message: `Empresa "${companyName}" no tiene estructura mapeada`
    }
  };
}

const rootStructure = companyConfig.structure.structure;

function findDirFlexible(subdirs, target) {
  if (!subdirs) return null;
  const normalizedTarget = target
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  for (const [key, value] of Object.entries(subdirs)) {
    const normalizedKey = key
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (normalizedKey === normalizedTarget) {
      return value;
    }
  }
  return null;
}

var indicadoresPath = null;
var ubicacionesAPrueba = [
  { modulo: "3. Gestion de la Salud", submodulo: "3.3.1 Frecuencia de la Accidentalidad" },
  { modulo: "3. Gestion de la Salud", submodulo: "3.2.3 Frecuencia de la Accidentalidad" },
  { modulo: "6. Verificacion", submodulo: "6.1.1 Definicion de indicadores" },
  { modulo: "6. Verificación", submodulo: "6.1.1 Definición de indicadores" },
];

for (var i = 0; i < ubicacionesAPrueba.length; i++) {
  var loc = ubicacionesAPrueba[i];
  var modulo = findDirFlexible(rootStructure.subdirectories, loc.modulo);
  if (modulo && modulo.subdirectories) {
    var submodulo = findDirFlexible(modulo.subdirectories, loc.submodulo);
    if (submodulo) {
      indicadoresPath = submodulo;
      break;
    }
  }
}

if (!indicadoresPath) {
  for (var key in rootStructure.subdirectories) {
    if (key.toLowerCase().includes('indicador') || key.toLowerCase().includes('frecuencia')) {
      indicadoresPath = rootStructure.subdirectories[key];
      break;
    }
  }
}

if (!indicadoresPath) {
  return {
    success: false,
    error: {
      code: 'SUBMODULE_NOT_FOUND',
      message: 'No se encontró carpeta de indicadores'
    }
  };
}

excelBridge.configurarRutasConRuta(indicadoresPath.path, currentYear);

const result = await excelBridge.leerIndicadores();

return result;
} catch (error) {
console.error('[IndicadoresSalud] Error:', error);
return {
  success: false,
  error: {
    code: 'INDICADORES_READ_ERROR',
    message: error.message
  }
};
}
});

// =============================================================================
// Indicadores de Salud - Listar archivos disponibles + Duplicar para nuevo año
// =============================================================================

ipcMain.handle('get-indicadores-files', async (event, { companyName, submodule }) => {
  try {
    const configData = await fsp.readFile(configPath, 'utf8').catch(() => '{}');
    const config = JSON.parse(configData);

    const normalizedInput = (companyName || '').toLowerCase();
    const companyKey = Object.keys(config.companyPaths || {}).find(
      key => key.toLowerCase() === normalizedInput
    );

    const companyConfig = companyKey ? config.companyPaths[companyKey] : null;
    if (!companyConfig || !companyConfig.root || !companyConfig.structure?.structure) {
      return { success: false, error: { code: 'CONFIG_NOT_FOUND' } };
    }

    const rootStructure = companyConfig.structure.structure;

    function findDirFlexible(subdirs, target) {
      if (!subdirs) return null;
      const normalizedTarget = target.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
      for (const [key, value] of Object.entries(subdirs)) {
        const normalizedKey = key.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
        if (normalizedKey === normalizedTarget) return value;
      }
      return null;
    }

    var searchPaths = [];
    if (submodule === '3.3.1') {
      searchPaths = [
        { modulo: "3. Gestion de la Salud", submodulo: "3.3.1 Frecuencia de la Accidentalidad" },
        { modulo: "3. Gestion de la Salud", submodulo: "3.2.3 Frecuencia de la Accidentalidad" },
        { modulo: "6. Verificacion", submodulo: "6.1.1 Definicion de indicadores" },
      ];
    } else if (submodule === '3.3.2') {
      searchPaths = [
        { modulo: "3. Gestion de la Salud", submodulo: "3.3.2 Severidad de la Accidentalidad" },
        { modulo: "3. Gestion de la Salud", submodulo: "3.3.1 Frecuencia de la Accidentalidad" },
        { modulo: "6. Verificacion", submodulo: "6.1.1 Definicion de indicadores" },
      ];
    } else if (submodule === '3.3.3') {
      searchPaths = [
        { modulo: "3. Gestion de la Salud", submodulo: "3.3.3 Proporcion de accidentes de trabajo mortales" },
        { modulo: "3. Gestion de la Salud", submodulo: "3.3.3 Indice de Mortalidad" },
        { modulo: "3. Gestion de la Salud", submodulo: "3.3.3 Proporcion de accidentes mortales" },
      ];
    }

    var foundPath = null;
    for (var i = 0; i < searchPaths.length; i++) {
      var loc = searchPaths[i];
      var modulo = findDirFlexible(rootStructure.subdirectories, loc.modulo);
      if (modulo && modulo.subdirectories) {
        var submodulo = findDirFlexible(modulo.subdirectories, loc.submodulo);
        if (submodulo) {
          foundPath = submodulo;
          break;
        }
      }
    }

    if (!foundPath) {
      for (var key in rootStructure.subdirectories) {
        if (key.toLowerCase().includes('indicador') || key.toLowerCase().includes('frecuencia')) {
          foundPath = rootStructure.subdirectories[key];
          break;
        }
      }
    }

    if (!foundPath) {
      return { success: false, error: { code: 'SUBMODULE_NOT_FOUND' } };
    }

    const availableFiles = excelBridge.listarIndicadoresFiles(foundPath.path);
    return { success: true, files: availableFiles, folderPath: foundPath.path };
  } catch (error) {
    return { success: false, error: { code: 'LIST_FILES_ERROR', message: error.message } };
  }
});

ipcMain.handle('duplicate-indicadores-file', async (event, { currentFilePath, newYear }) => {
  try {
    if (!currentFilePath || !fs.existsSync(currentFilePath)) {
      return { success: false, error: { code: 'FILE_NOT_FOUND', message: 'Archivo origen no encontrado' } };
    }

    const dir = path.dirname(currentFilePath);
    const ext = path.extname(currentFilePath);
    const baseName = path.basename(currentFilePath, ext);

    const yearMatch = baseName.match(/(20\d{2})/);
    let newFileName;
    if (yearMatch) {
      newFileName = baseName.replace(yearMatch[1], String(newYear)) + ext;
    } else {
      newFileName = baseName + ' ' + newYear + ext;
    }

    const newFilePath = path.join(dir, newFileName);

    if (fs.existsSync(newFilePath)) {
      return { success: false, error: { code: 'FILE_EXISTS', message: `Ya existe "${newFileName}"` } };
    }

    fs.copyFileSync(currentFilePath, newFilePath);

    const ExcelJS = require('exceljs');
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(newFilePath);

    const ROWS_TO_CLEAR = [9, 11, 13, 15, 17, 19, 20];
    const DATA_COLS = [5, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25, 27];

    workbook.eachSheet(function(worksheet) {
      ROWS_TO_CLEAR.forEach(function(rowNum) {
        const row = worksheet.getRow(rowNum);
        if (row) {
          DATA_COLS.forEach(function(colNum) {
            const cell = row.getCell(colNum);
            if (cell && cell.type !== ExcelJS.ValueType.Null) {
              cell.value = 0;
            }
          });
        }
      });
    });

    await workbook.xlsx.writeFile(newFilePath);

    return {
      success: true,
      newFilePath: newFilePath,
      newFileName: newFileName,
      message: `Archivo duplicado como "${newFileName}" con datos de ejecución limpiados`
    };
  } catch (error) {
    console.error('[duplicate-indicadores-file] Error:', error);
    return { success: false, error: { code: 'DUPLICATE_ERROR', message: error.message } };
  }
});

// Índice de Mortalidad - Handlers IPC (Submódulo 3.3.3)
// =============================================================================

// Configurar rutas de archivos Excel para una empresa específica
ipcMain.handle('mortalidad:configurar-rutas', async (event, companyName, year) => {
  console.log('[IndiceMortalidad][MAIN] ===== HANDLER CALLED =====');
  console.log('[IndiceMortalidad][MAIN] companyName recibido:', companyName);

  try {
    const configData = await fsp.readFile(configPath, 'utf8').catch(() => '{}');
    const config = JSON.parse(configData);

    const normalizedInput = (companyName || '').toLowerCase();
    const companyKey = Object.keys(config.companyPaths || {}).find(
      key => key.toLowerCase() === normalizedInput
    );

    const companyConfig = companyKey ? config.companyPaths[companyKey] : null;

    if (!companyConfig || !companyConfig.root) {
      return {
        success: false,
        error: {
          code: 'COMPANY_NOT_FOUND',
          message: `Empresa "${companyName}" no encontrada`
        }
      };
    }

    if (!companyConfig.structure?.structure) {
      return {
        success: false,
        error: {
          code: 'NO_STRUCTURE',
          message: `Empresa "${companyName}" no tiene estructura mapeada`
        }
      };
    }

    const rootStructure = companyConfig.structure.structure;

    function findDirFlexible(subdirs, target) {
      if (!subdirs) return null;

      const normalizedTarget = target
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim();

      for (const [key, value] of Object.entries(subdirs)) {
        const normalizedKey = key
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/\s+/g, ' ')
          .trim();

        if (normalizedKey === normalizedTarget) {
          return value;
        }
      }
      return null;
    }

    // Buscar carpeta de indicadores - probar múltiples ubicaciones
    var mortalidadPath = null;
var ubicacionesAPrueba = [
  { modulo: "6. Verificacion", submodulo: "6.1.1 Definicion de indicadores" },
  { modulo: "6. Verificación", submodulo: "6.1.1 Definición de indicadores" },
  { modulo: "3. Gestion de la Salud", submodulo: "3.3.3 Proporcion de accidentes de trabajo mortales" },
  { modulo: "3. Gestion de la Salud", submodulo: "3.3.3 Indice de Mortalidad" },
  { modulo: "3. Gestion de la Salud", submodulo: "3.3.3 Proporcion de accidentes mortales" },
];

    for (var i = 0; i < ubicacionesAPrueba.length; i++) {
      var loc = ubicacionesAPrueba[i];
      var modulo = findDirFlexible(rootStructure.subdirectories, loc.modulo);
      if (modulo && modulo.subdirectories) {
        var submodulo = findDirFlexible(modulo.subdirectories, loc.submodulo);
        if (submodulo) {
          mortalidadPath = submodulo;
          console.log('[IndiceMortalidad][MAIN] ENCONTRADO en:', loc.modulo, '->', loc.submodulo);
          break;
        }
      }
    }

    if (!mortalidadPath) {
      return {
        success: false,
        error: {
          code: 'SUBMODULE_NOT_FOUND',
          message: 'No se encontró carpeta de indicadores de mortalidad'
        }
      };
    }

    console.log('[IndiceMortalidad][MAIN] mortalidadPath.path:', mortalidadPath.path);

const rutas = excelBridge.configurarRutasConRuta(mortalidadPath.path, year);

_setRuta('mortalidad', rutas.indicadores, null, companyConfig.root, year);

return {
        success: true,
        data: {
          indicadores: rutas.indicadores ? path.basename(rutas.indicadores) : null,
          selectedFile: rutas.selectedFile,
          availableFiles: rutas.availableFiles
        }
      };
  } catch (error) {
    console.error('[IndiceMortalidad][MAIN] EXCEPTION:', error.message);
    return {
      success: false,
      error: {
        code: 'CONFIG_ERROR',
        message: error.message
      }
    };
  }
});

// Leer indicadores desde Excel de origen
ipcMain.handle('mortalidad:leer-indicadores', async () => {
try {
var rutas = _getRuta('mortalidad');
var result = await excelBridge.leerIndicadoresMortalidad(rutas && rutas.indicadores);

// Enriquecer con datos de severidad-data.json
// REGLA: diasCargados === 6000 → 1 evento mortal en ese mes
// Total AT Mortales = conteo de meses con 6000 días cargados
if (result.success && result.data && result.data.eventosMortalesMensual) {
  var companyRoot = rutas && rutas.companyRoot;
  var year = rutas && rutas.year || new Date().getFullYear();
  if (companyRoot) {
    var jsonPath = path.join(companyRoot, 'severidad-data.json');
    if (fs.existsSync(jsonPath)) {
      try {
        var rawData = await fsp.readFile(jsonPath, 'utf8');
        var allSevData = JSON.parse(rawData);
        var yearSevData = allSevData[String(year)] || {};
        var totalATMortales = 0;

        result.data.eventosMortalesMensual.forEach(function(row) {
          var mesData = yearSevData[String(row.mes)] || {};
          var diasCargados = mesData.diasCargados || 0;
          var esMortal = diasCargados === 6000;

          row.diasCargados = diasCargados;
          row.eventosMortales = esMortal ? 1 : 0;

          if (esMortal) totalATMortales++;
        });

        result.data.totalATMortales = totalATMortales;
        result.data.eventos = result.data.eventosMortalesMensual.map(function(r) { return r.eventosMortales; });
        console.log('[IndiceMortalidad] AT mortales desde severidad:', totalATMortales);
      } catch (jsonErr) {
        console.error('[IndiceMortalidad] Error leyendo severidad-data.json:', jsonErr);
        result.data.totalATMortales = 0;
      }
    } else {
      result.data.totalATMortales = 0;
    }
  } else {
    result.data.totalATMortales = 0;
  }

  // ── Auto-fill Total AT desde Registro Estadístico 3.2.3 ──
  // Misma lógica que Frecuencia (3.3.1): contarATPorMes()
  if (companyRoot) {
    try {
      var gsDir = path.join(companyRoot, '3. Gestión de la Salud');
      var rutaRegistro = null;
      if (fs.existsSync(gsDir)) {
        var gsEntries = await fsp.readdir(gsDir);
        var folder323 = gsEntries.find(function(f) { return f.startsWith('3.2.3'); });
        if (folder323) {
          var subDir = path.join(gsDir, folder323);
          var subEntries = await fsp.readdir(subDir);
          var xlsxFile = subEntries.find(function(f) {
            return f.toLowerCase().endsWith('.xlsx') && !f.startsWith('~$');
          });
          if (xlsxFile) rutaRegistro = path.join(subDir, xlsxFile);
        }
      }

      if (rutaRegistro) {
        var resAT = await excelBridge.contarATPorMes(year, rutaRegistro);
        if (resAT.success && resAT.data && resAT.data.mensual) {
          var autoAT = resAT.data.mensual;
          var totalAT = 0;

          result.data.eventosMortalesMensual.forEach(function(row) {
            var autoCount = autoAT[row.mes] || 0;
            if (autoCount > 0) {
              row.totalATMes = autoCount;
            }
            totalAT += row.totalATMes;
          });

          result.data.totalAT = totalAT;
          console.log('[IndiceMortalidad] Total AT desde 3.2.3:', totalAT);
        }
      } else {
        console.warn('[IndiceMortalidad] Carpeta 3.2.3 no encontrada, usando AT del Excel');
      }
    } catch (autoErr) {
      console.warn('[IndiceMortalidad] Error auto-fill AT desde 3.2.3:', autoErr.message);
    }
  }
}

return result;
  } catch (error) {
    console.error('[IndiceMortalidad] Error leyendo indicadores:', error);
    return {
      success: false,
      error: {
        code: 'EXCEL_READ_ERROR',
        message: error.message
      }
    };
  }
});

// Escribir en Excel de origen
ipcMain.handle('mortalidad:escribir-excel', async (event, mes, campos) => {
try {
var rutas = _getRuta('mortalidad');
return await excelBridge.escribirEnExcelMortalidad(mes, campos, rutas && rutas.indicadores);
  } catch (error) {
    console.error('[IndiceMortalidad] Error escribiendo en Excel:', error);
    return {
      success: false,
      error: {
        code: 'EXCEL_WRITE_ERROR',
        message: error.message
      }
    };
  }
});

// =============================================================================
// Leer severidad-data.json desde mortalidad (validación cruzada)
// =============================================================================
ipcMain.handle('mortalidad:leer-severidad-json', async (event, companyName, year) => {
  try {
    var companyRoot = null;
    var configData = await fsp.readFile(configPath, 'utf8').catch(() => '{}');
    var config = JSON.parse(configData);
    var normalizedInput = (companyName || '').toLowerCase();
    var companyKey = Object.keys(config.companyPaths || {}).find(
      function(k) { return k.toLowerCase() === normalizedInput; }
    );
    var companyConfig = companyKey ? config.companyPaths[companyKey] : null;
    if (companyConfig && companyConfig.root) {
      companyRoot = companyConfig.root;
    }

    if (!companyRoot) {
      return { success: true, data: { meses: {} } };
    }

    var jsonPath = path.join(companyRoot, 'severidad-data.json');
    if (!fs.existsSync(jsonPath)) {
      return { success: true, data: { meses: {} } };
    }

    var rawData = await fsp.readFile(jsonPath, 'utf8');
    var allData = JSON.parse(rawData);
    var yearData = allData[String(year)] || {};

    var meses = {};
    for (var m = 1; m <= 12; m++) {
      var mesData = yearData[String(m)] || {};
      meses[m] = { diasCargados: mesData.diasCargados || 0 };
    }

    return { success: true, data: { meses: meses } };
  } catch (error) {
    console.error('[IndiceMortalidad] Error leyendo severidad-data.json:', error);
    return { success: true, data: { meses: {} } };
  }
});

// =============================================================================
// PREVALENCIA DE ENFERMEDAD LABORAL (Submódulo 3.3.4)
// =============================================================================
ipcMain.handle('prevalencia:configurar-rutas', async (event, companyName, year) => {
  console.log('[Prevalencia][MAIN] ===== HANDLER CALLED =====');
  console.log('[Prevalencia][MAIN] companyName recibido:', companyName);

  try {
    const configData = await fsp.readFile(configPath, 'utf8').catch(() => '{}');
    const config = JSON.parse(configData);

    const normalizedInput = (companyName || '').toLowerCase();
    const companyKey = Object.keys(config.companyPaths || {}).find(
      key => key.toLowerCase() === normalizedInput
    );

    const companyConfig = companyKey ? config.companyPaths[companyKey] : null;

    if (!companyConfig || !companyConfig.root) {
      return {
        success: false,
        error: {
          code: 'COMPANY_NOT_FOUND',
          message: `Empresa "${companyName}" no encontrada`
        }
      };
    }

    if (!companyConfig.structure?.structure) {
      return {
        success: false,
        error: {
          code: 'NO_STRUCTURE',
          message: `Empresa "${companyName}" no tiene estructura mapeada`
        }
      };
    }

    const rootStructure = companyConfig.structure.structure;

    function findDirFlexible(subdirs, target) {
      if (!subdirs) return null;
      const normalizedTarget = target
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      for (const [key, value] of Object.entries(subdirs)) {
        const normalizedKey = key
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/\s+/g, ' ')
          .trim();
        if (normalizedKey === normalizedTarget) {
          return value;
        }
      }
      return null;
    }

    var prevalenciaPath = null;
    var ubicacionesAPrueba = [
      { modulo: "3. Gestion de la Salud", submodulo: "3.3.4 Prevalencia de enfermedad laboral" },
      { modulo: "3. Gestion de la Salud", submodulo: "3.3.4 Medicion de la prevalencia de enfermedades laborales" },
      { modulo: "3. Gestion de la Salud", submodulo: "3.3.4 Prevalencia de Enfermedad Laboral" },
    ];

    for (var i = 0; i < ubicacionesAPrueba.length; i++) {
      var loc = ubicacionesAPrueba[i];
      var modulo = findDirFlexible(rootStructure.subdirectories, loc.modulo);
      if (modulo && modulo.subdirectories) {
        var submodulo = findDirFlexible(modulo.subdirectories, loc.submodulo);
        if (submodulo) {
          prevalenciaPath = submodulo;
          console.log('[Prevalencia][MAIN] ENCONTRADO en:', loc.modulo, '->', loc.submodulo);
          break;
        }
      }
    }

    if (!prevalenciaPath) {
      return {
        success: false,
        error: {
          code: 'SUBMODULE_NOT_FOUND',
          message: 'No se encontró carpeta de indicadores de prevalencia'
        }
      };
    }

    console.log('[Prevalencia][MAIN] prevalenciaPath.path:', prevalenciaPath.path);

    const rutas = excelBridge.configurarRutasConRuta(prevalenciaPath.path, year);

    _setRuta('prevalencia', rutas.indicadores, null, companyConfig.root, year);

    return {
      success: true,
      data: {
        indicadores: rutas.indicadores ? path.basename(rutas.indicadores) : null,
        selectedFile: rutas.selectedFile,
        availableFiles: rutas.availableFiles
      }
    };
  } catch (error) {
    console.error('[Prevalencia][MAIN] EXCEPTION:', error.message);
    return {
      success: false,
      error: {
        code: 'CONFIG_ERROR',
        message: error.message
      }
    };
  }
});

ipcMain.handle('prevalencia:leer-indicadores', async () => {
  try {
    var rutas = _getRuta('prevalencia');
    var result = await excelBridge.leerIndicadoresPrevalencia(rutas && rutas.indicadores);
    return result;
  } catch (error) {
    console.error('[Prevalencia] Error leyendo indicadores:', error);
    return {
      success: false,
      error: {
        code: 'EXCEL_READ_ERROR',
        message: error.message
      }
    };
  }
});

ipcMain.handle('prevalencia:escribir-excel', async (event, mes, campos) => {
  try {
    var rutas = _getRuta('prevalencia');
    return await excelBridge.escribirEnExcelPrevalencia(mes, campos, rutas && rutas.indicadores);
  } catch (error) {
    console.error('[Prevalencia] Error escribiendo en Excel:', error);
    return {
      success: false,
      error: {
        code: 'EXCEL_WRITE_ERROR',
        message: error.message
      }
    };
  }
});

// =============================================================================
// INCIDENCIA DE ENFERMEDAD LABORAL (Submódulo 3.3.5)
// =============================================================================
ipcMain.handle('incidencia:configurar-rutas', async (event, companyName, year) => {
  console.log('[Incidencia][MAIN] ===== HANDLER CALLED =====');
  console.log('[Incidencia][MAIN] companyName recibido:', companyName);

  try {
    const configData = await fsp.readFile(configPath, 'utf8').catch(() => '{}');
    const config = JSON.parse(configData);

    const normalizedInput = (companyName || '').toLowerCase();
    const companyKey = Object.keys(config.companyPaths || {}).find(
      key => key.toLowerCase() === normalizedInput
    );

    const companyConfig = companyKey ? config.companyPaths[companyKey] : null;

    if (!companyConfig || !companyConfig.root) {
      return {
        success: false,
        error: {
          code: 'COMPANY_NOT_FOUND',
          message: `Empresa "${companyName}" no encontrada`
        }
      };
    }

    if (!companyConfig.structure?.structure) {
      return {
        success: false,
        error: {
          code: 'NO_STRUCTURE',
          message: `Empresa "${companyName}" no tiene estructura mapeada`
        }
      };
    }

    const rootStructure = companyConfig.structure.structure;

    function findDirFlexible(subdirs, target) {
      if (!subdirs) return null;
      const normalizedTarget = target
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      for (const [key, value] of Object.entries(subdirs)) {
        const normalizedKey = key
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/\s+/g, ' ')
          .trim();
        if (normalizedKey === normalizedTarget) {
          return value;
        }
      }
      return null;
    }

    var incidenciaPath = null;
    var ubicacionesAPrueba = [
      { modulo: "3. Gestion de la Salud", submodulo: "3.3.5 Incidencia de enfermedad laboral" },
      { modulo: "3. Gestion de la Salud", submodulo: "3.3.5 Medicion de la incidencia de enfermedades laborales" },
      { modulo: "3. Gestion de la Salud", submodulo: "3.3.5 Incidencia de Enfermedad Laboral" },
    ];

    for (var i = 0; i < ubicacionesAPrueba.length; i++) {
      var loc = ubicacionesAPrueba[i];
      var modulo = findDirFlexible(rootStructure.subdirectories, loc.modulo);
      if (modulo && modulo.subdirectories) {
        var submodulo = findDirFlexible(modulo.subdirectories, loc.submodulo);
        if (submodulo) {
          incidenciaPath = submodulo;
          console.log('[Incidencia][MAIN] ENCONTRADO en:', loc.modulo, '->', loc.submodulo);
          break;
        }
      }
    }

    if (!incidenciaPath) {
      return {
        success: false,
        error: {
          code: 'SUBMODULE_NOT_FOUND',
          message: 'No se encontró carpeta de indicadores de incidencia'
        }
      };
    }

    console.log('[Incidencia][MAIN] incidenciaPath.path:', incidenciaPath.path);

    const rutas = excelBridge.configurarRutasConRuta(incidenciaPath.path, year);

    _setRuta('incidencia', rutas.indicadores, null, companyConfig.root, year);

    return {
      success: true,
      data: {
        indicadores: rutas.indicadores ? path.basename(rutas.indicadores) : null,
        selectedFile: rutas.selectedFile,
        availableFiles: rutas.availableFiles
      }
    };
  } catch (error) {
    console.error('[Incidencia][MAIN] EXCEPTION:', error.message);
    return {
      success: false,
      error: {
        code: 'CONFIG_ERROR',
        message: error.message
      }
    };
  }
});

ipcMain.handle('incidencia:leer-indicadores', async () => {
  try {
    var rutas = _getRuta('incidencia');
    var result = await excelBridge.leerIndicadoresIncidencia(rutas && rutas.indicadores);
    return result;
  } catch (error) {
    console.error('[Incidencia] Error leyendo indicadores:', error);
    return {
      success: false,
      error: {
        code: 'EXCEL_READ_ERROR',
        message: error.message
      }
    };
  }
});

ipcMain.handle('incidencia:escribir-excel', async (event, mes, campos) => {
  try {
    var rutas = _getRuta('incidencia');
    return await excelBridge.escribirEnExcelIncidencia(mes, campos, rutas && rutas.indicadores);
  } catch (error) {
    console.error('[Incidencia] Error escribiendo en Excel:', error);
    return {
      success: false,
      error: {
        code: 'EXCEL_WRITE_ERROR',
        message: error.message
      }
    };
  }
});

// Iniciar el servidor OnlyOffice al iniciar la aplicación
app.whenReady().then(() => {
    // 📦707-fix24 (2026-08-14) — Idempotente, ver comentario del primer whenReady.
    app.setAppUserModelId('com.jrfsoluciones.sgsst');

    createWindow();

    // 📦 Loop 47b (2026-07-21) — Menú nativo oculto en producción
    // Combinado con autoHideMenuBar: true en el BrowserWindow:
    //   - Modo DESARROLLO: menú OCULTO por defecto, aparece con Alt (estándar Windows)
    //   - Modo PRODUCCIÓN: menú OCULTO por defecto, aparece con Alt (mismo comportamiento)
    // 🐛bug-fix (2026-07-30) — En producción se muestra un menú MINIMALISTA solo
    // con opciones de debug (Recargar, Forzar Recarga, Herramientas de desarrollo)
    // en lugar del menú default completo de Electron. El user (consultor) puede
    // presionar Alt para ver DevTools y diagnosticar errores en la app instalada
    // del cliente. En dev se mantiene el menú default (que ya tiene esas opciones).
    if (app.isPackaged) {
        // Menú debug minimalista para producción. Se muestra con Alt gracias
        // a autoHideMenuBar: true de la BrowserWindow (comportamiento estándar
        // de Windows: Discord, Slack, VSCode, etc.).
        const debugMenu = Menu.buildFromTemplate([
            {
                label: 'Debug',
                submenu: [
                    { label: 'Recargar', accelerator: 'CmdOrCtrl+R', role: 'reload' },
                    { label: 'Forzar Recarga (sin caché)', accelerator: 'CmdOrCtrl+Shift+R', role: 'forceReload' },
                    { type: 'separator' },
                    { label: 'Herramientas de desarrollo', accelerator: 'F12', role: 'toggleDevTools' },
                    { type: 'separator' },
                    { role: 'resetZoom' },
                    { role: 'zoomIn' },
                    { role: 'zoomOut' },
                    { type: 'separator' },
                    { role: 'togglefullscreen' }
                ]
            }
        ]);
        Menu.setApplicationMenu(debugMenu);
        console.log('[MAIN] Menú debug minimalista activo (oculto, Alt para mostrar — app empaquetada / producción)');
    } else {
        console.log('[MAIN] Menú nativo (default) oculto por defecto, presionar Alt para mostrar — modo desarrollo');
    }

    // Iniciar el servidor OnlyOffice Bridge
    startOnlyOfficeBridge();

    // Auto-arranque de firma-service (solo si la carpeta existe; dev o build con el servicio incluido)
    startFirmaService();
    
    // NOTA: El servidor LLM ya no se inicia automáticamente.
    // El análisis de accidentes usa spawn directo con Invest_APP_V_3.py
    // que carga el modelo una sola vez usando el patrón Singleton.

    // Iniciar la búsqueda de actualizaciones una vez que la app esté lista
// autoUpdater.checkForUpdatesAndNotify(); // TEMPORAL: Comentado

    app.on('activate', () => {
        // En macOS, es común volver a crear una ventana en la aplicación cuando
        // se hace clic en el ícono del dock y no hay otras ventanas abiertas.
        if (BrowserWindow.getAllWindows().length === 0) {
            createWindow();
        }
    });
});
