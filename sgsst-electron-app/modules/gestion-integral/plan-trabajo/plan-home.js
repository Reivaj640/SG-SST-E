// plan-home.js - Lógica del Portal de Bienvenida Plan de Trabajo
// Este script se carga dinámicamente desde plan-trabajo-logic.js
//
// 📦1191 · La portada habla con los diálogos de la app: el `confirm()` nativo
// de Electron (el dialog gris de la captura) se cambió por KairConfirm, el
// modal que ya usan los demás módulos, y los `alert()` por KairConfirm.alert
// y KAIRToast. Y el clonado real usa el mismo camino que el tablero
// (duplicate-budget-file), no un read/write de Excel con un nombre fijo que
// en la carpeta del cliente nunca existió.

/* 📦1192 · El portal se inyecta DESPUÉS de que el documento ya cargó: si el
   script esperara al DOMContentLoaded, nunca se inicializaría (por eso la
   píldora "Año Activo" se quedaba en el año escrito a mano en el HTML). */
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializePortal);
} else {
    initializePortal();
}

/**
 * Arranque del portal: carga el año activo real (de los archivos de la
 * carpeta del submódulo) y lo pinta en la píldora del encabezado.
 */
async function initializePortal() {
    try {
        await loadActiveYear();
    } catch (error) {
        console.log('[plan-home] Error inicializando:', error.message);
        document.getElementById('activeYear').textContent = new Date().getFullYear();
    }
}

/* ═════════════ Diálogos de la app (KairConfirm + KAIRToast) ═════════════ */

/**
 * El modal de confirmación de la app. Se busca primero en el padre (por si
 * esta pantalla viviera dentro de un iframe) y después en esta misma ventana.
 */
function _kairConfirm() {
    return (window.parent && window.parent.KairConfirm)
        ? window.parent.KairConfirm
        : (window.KairConfirm || null);
}

/** Aviso flotante de la app (éxito / error / aviso). */
function _kairToast(mensaje, tipo) {
    if (window.KAIRToast && typeof window.KAIRToast.show === 'function') {
        window.KAIRToast.show(mensaje, tipo || 'info');
        return;
    }
    console.log('[plan-home] ' + (tipo || 'info') + ': ' + mensaje);
}

/** Escapa texto para meterlo como HTML (los nombres de archivo vienen del disco). */
function _esc(texto) {
    return String(texto == null ? '' : texto)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/**
 * Aviso en el modal de la app. Si KairConfirm no estuviera disponible
 * (prueba o carga desordenada), cae al alert() nativo para no perder el aviso.
 */
async function _aviso(titulo, mensaje, tipo) {
    const kc = _kairConfirm();
    if (kc && typeof kc.alert === 'function') {
        await kc.alert({ title: titulo, message: mensaje, type: tipo || 'info' });
        return;
    }
    alert(titulo + '\n\n' + mensaje);
}

/* ═════════════ Los planes reales de la carpeta ═════════════ */

/**
 * 📦1191 · Detecta los archivos REALES del submódulo (mismo contrato que el
 * motor plan-datos.js). Antes la portada preguntaba 'detect-years-request',
 * que NADIE atendía: la promesa no se resolvía nunca y la píldora "Año Activo"
 * se quedaba en el 2025 escrito a mano en el HTML.
 */
var _planes = null;

async function loadActiveYear() {
    try {
        const planes = await detectarPlanes();
        _planes = planes;
        const anio = planes.anios.length ? planes.anios[0] : new Date().getFullYear();
        document.getElementById('activeYear').textContent = anio;
    } catch (error) {
        console.log('[plan-home] No se pudieron detectar los planes:', error.message);
        document.getElementById('activeYear').textContent = new Date().getFullYear();
    }
}

/**
 * Devuelve { archivos: {anio: nombre}, anios: [anio...], subPath: ruta }.
 * Si hay dos archivos del mismo año (el .xls del cliente y la copia .xlsx en
 * la que la app trabaja), se queda con la COPIA: es la que tiene los cambios
 * guardados (📦1166).
 */
async function detectarPlanes() {
    const company = (window.planPortalComponent && window.planPortalComponent.companyName) || '';
    const sub = await callParentAPI('find-submodule-path', {
        company: company,
        module: 'Gestión Integral',
        submodule: '2.4.1 Plan de Trabajo Anual'
    });
    if (!sub.success) throw new Error('No se encontró la carpeta del submódulo.');

    const res = await callParentAPI('get-documents-in-folder', sub.path);
    const archivos = {};
    if (res.success && Array.isArray(res.files)) {
        res.files.forEach(function (item) {
            const nombre = String(item.name || '');
            const ext = nombre.substring(nombre.lastIndexOf('.')).toLowerCase();
            if (['.xls', '.xlsx', '.xlsm'].indexOf(ext) === -1) return;
            if (nombre.indexOf('~$') === 0) return;
            const m = nombre.match(/20\d{2}/);
            if (!m) return;
            const anio = m[0];
            const actual = archivos[anio];
            const esCopia = /\.xlsx$/i.test(nombre);
            const actualEsCopia = actual && /\.xlsx$/i.test(actual);
            if (!actual || (esCopia && !actualEsCopia)) archivos[anio] = nombre;
        });
    }
    const anios = Object.keys(archivos).sort(function (a, b) { return b - a; });
    return { archivos: archivos, anios: anios, subPath: sub.path };
}

/**
 * 📦1191 · El nombre del archivo que se va a crear: el proceso principal
 * reemplaza el PRIMER año del nombre (mismo cálculo que duplicate-budget-file).
 */
function _nombreClonado(archivoOrigen, anioDestino) {
    const ext = archivoOrigen.substring(archivoOrigen.lastIndexOf('.'));
    const base = archivoOrigen.substring(0, archivoOrigen.length - ext.length);
    const m = base.match(/20\d{2}/);
    if (m) {
        const i = base.indexOf(m[0]);
        return base.slice(0, i) + String(anioDestino) + base.slice(i + m[0].length) + ext;
    }
    return base + '_' + anioDestino + ext;
}

/**
 * Navegar hacia atrás al módulo principal
 */
function goBackToModule() {
  if (window.planPortalComponent) {
    window.planPortalComponent.goBackToModuleHome();
  }
}

/**
 * Entrar al cronograma (llamar al componente padre)
 */
function enterCronograma() {
    // Llamar al método del PlanTrabajoComponent
    if (window.planPortalComponent) {
        window.planPortalComponent.enterCronograma();
    } else {
        _aviso('No se pudo abrir el cronograma', 'El módulo no está disponible en esta ventana.', 'error');
    }
}

/**
 * Importar desde Excel
 */
function importFromExcel() {
    _aviso('Importar desde Excel', 'Esta acción abrirá un selector de archivos para cargar un nuevo plan de trabajo.', 'info');
}

/* 📦1193 · Los iconos del modal de periodos (los mismos del tablero). */
const _SVG_DOC = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3.5h9.5L19 8v12.5H5Z"/><path d="M14 3.5V8h4.5"/><path d="M8.5 12.5h7M8.5 16h7"/></svg>';
const _SVG_CHECK = '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';

/**
 * 📦1192 · Exportar el plan: el owner elige UNO o VARIOS periodos y el
 * formato. Antes esto era un aviso que no exportaba nada y que siempre
 * nombraba un solo año (el que estaba escrito a mano en el HTML).
 * 📦1193 · El modal es el MISMO selector de periodos del tablero (misma
 * estructura y el mismo CSS: plan-modal.css).
 */
async function exportPlan() {
    let planes = null;
    try {
        planes = await detectarPlanes();
        _planes = planes;
    } catch (error) {
        console.error('[plan-home] Error detectando los planes:', error);
        await _aviso('No se pudo leer el Plan de Trabajo',
            'No se encontró la carpeta del submódulo o no se pudo leer.\n\nDetalle: ' + error.message,
            'error');
        return;
    }

    if (!planes.anios.length) {
        await _aviso('No hay plan de trabajo para exportar',
            'En la carpeta del submódulo no hay ningún archivo Excel de Plan de Trabajo. Importa un plan primero y vuelve a intentar.',
            'warning');
        return;
    }

    _abrirModalExportar(planes);
}

/**
 * 📦1192 · Escape cierra el modal (como el resto de diálogos de la app).
 */
function _escapeExportar(e) {
    if (e.key !== 'Escape') return;
    _cerrarModalExportar();
    _cerrarModalClonar();
}

/**
 * 📦1194 · Escape cierra el modal de CLONAR (como el resto de diálogos de la
 * app). Antes solo el de exportar escuchaba la tecla: el de clonar se quedaba
 * abierto y el owner tenía que buscar la X para salir.
 */
function _escapeClonar(e) {
    if (e.key !== 'Escape') return;
    _cerrarModalClonar();
}

/**
 * 📦1192 · El modal de exportación: los periodos que hay en la carpeta
 * (con el archivo de cada uno) y el formato. Reutiliza las clases del
 * modal de la app (KairConfirm) para que se vea igual que el resto.
 */
function _abrirModalExportar(planes) {
    const modal = document.getElementById('plan-export');
    const lista = document.getElementById('plan-export-years');
    const formatos = document.getElementById('plan-export-formatos');
    if (!modal || !lista || !formatos) return;

    /* 📦1195 · Los botones se enganchan CADA vez que el modal se abre: si el
       HTML del portal se vuelve a inyectar, el nodo viejo (con su manejador)
       desaparece y el nuevo se queda sin onclick -> el clic no hace NADA. */
    _enlazarBotonesExportar();

    /* 📦1193 · Las tarjetas son las del tablero: el anio en grande, el icono
       de documento y el archivo debajo. El mas reciente viene marcado. */
    lista.innerHTML = '';
    planes.anios.forEach(function (anio, i) {
        const tarjeta = document.createElement('button');
        tarjeta.type = 'button';
        tarjeta.className = 'kair-year' + (i === 0 ? ' is-sel' : '');
        tarjeta.setAttribute('data-anio', anio);
        tarjeta.innerHTML =
            '<span class="kair-year__ico">' + _SVG_DOC + '</span>' +
            '<b>' + _esc(anio) + '</b>' +
            '<small>' + _esc(planes.archivos[anio]) + '</small>' +
            '<span class="kair-year__check">' + _SVG_CHECK + '</span>';
        tarjeta.addEventListener('click', function () {
            tarjeta.classList.toggle('is-sel');
        });
        lista.appendChild(tarjeta);
    });

    /* El formato: las mismas tarjetas, pero de una sola elección. */
    formatos.innerHTML = '';
    [
        { id: 'excel', titulo: 'Excel del plan', detalle: 'Copia del archivo del periodo.' },
        { id: 'pdf', titulo: 'Informe gerencial', detalle: 'El documento con indicadores.' }
    ].forEach(function (op, i) {
        const tarjeta = document.createElement('button');
        tarjeta.type = 'button';
        tarjeta.className = 'kair-year' + (i === 0 ? ' is-sel' : '');
        tarjeta.setAttribute('data-formato', op.id);
        tarjeta.innerHTML =
            '<span class="kair-year__ico">' + _SVG_DOC + '</span>' +
            '<b>' + _esc(op.titulo) + '</b>' +
            '<small>' + _esc(op.detalle) + '</small>' +
            '<span class="kair-year__check">' + _SVG_CHECK + '</span>';
        tarjeta.addEventListener('click', function () {
            formatos.querySelectorAll('.kair-year').forEach(function (otra) {
                otra.classList.remove('is-sel');
            });
            tarjeta.classList.add('is-sel');
            _notaExportar(op.id);
        });
        formatos.appendChild(tarjeta);
    });

    _notaExportar('excel');
    _abrirOverlay(modal);
    document.addEventListener('keydown', _escapeExportar);
    const btn = document.getElementById('plan-export-ok');
    if (btn) btn.focus();
}

/**
 * 📦1195 · Los botones del modal de exportar (y los del de clonar) se
 * enganchan aqui, al abrir el modal. addEventListener con la MISMA funcion es
 * idempotente: enganchar dos veces no dispara el clic dos veces.
 */
function _enlazarBotonesExportar() {
    const btnOk = document.getElementById('plan-export-ok');
    const btnX = document.getElementById('plan-export-x');
    const modal = document.getElementById('plan-export');
    if (btnOk) btnOk.addEventListener('click', _exportarSeleccion);
    if (btnX) btnX.addEventListener('click', _cerrarModalExportar);
    if (modal) modal.addEventListener('click', _cerrarSiClicFuera);
}

function _enlazarBotonesClonar() {
    const btnOk = document.getElementById('plan-clonar-ok');
    const btnX = document.getElementById('plan-clonar-x');
    const modal = document.getElementById('plan-clonar');
    if (btnOk) btnOk.addEventListener('click', _clonarSeleccion);
    if (btnX) btnX.addEventListener('click', _cerrarModalClonar);
    if (modal) modal.addEventListener('click', _cerrarSiClicFuera);
}

/** El clic FUERA del modal (en el velo) lo cierra. */
function _cerrarSiClicFuera(e) {
    if (e.target !== e.currentTarget) return;
    if (e.currentTarget && e.currentTarget.id === 'plan-clonar') _cerrarModalClonar();
    else _cerrarModalExportar();
}

/**
 * 📦1195 · El boton dice que esta trabajando: un clic que no se ve es un
 * clic que el Dueño cree que fallo (trampa 374).
 */
var _htmlBotonExportar = null;
function _botonExportar(estado) {
    const btn = document.getElementById('plan-export-ok');
    if (!btn) return;
    if (!_htmlBotonExportar) _htmlBotonExportar = btn.innerHTML;
    if (estado === 'ocupado') {
        btn.disabled = true;
        btn.setAttribute('aria-busy', 'true');
        btn.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M21 12a9 9 0 1 1-6.2-8.6"/></svg> Exportando\u2026';
    } else {
        btn.disabled = false;
        btn.removeAttribute('aria-busy');
        btn.innerHTML = _htmlBotonExportar;
    }
}

/**
 * 📦1195 · Rastro en el log de la app: para saber hasta donde llegó la
 * exportación (si vuelve a fallar, el log lo dice).
 */
function _log(mensaje) {
    console.log('[plan-home] ' + mensaje);
    try {
        if (window.electronAPI && typeof window.electronAPI.planLog === 'function') {
            window.electronAPI.planLog(mensaje);
        }
    } catch (e) { /* el log nunca debe romper la exportación */ }
}

/**
 * 📦1194 · La nota del pie dice LO QUE VA A PASAR segun el formato: con Excel
 * se copia el archivo del periodo, con PDF se genera un informe. Antes decia
 * "se crea una copia" para los dos casos (y con PDF no es una copia).
 */
function _notaExportar(formato) {
    const nota = document.getElementById('plan-export-note');
    if (!nota) return;
    /* 📦1195 · La nota dice DONDE queda el archivo: el Dueño tiene que saber
       que el archivo se guarda donde EL elija (no en un sitio escondido). */
    nota.textContent = (formato === 'pdf')
        ? 'Se genera un informe en PDF por cada periodo elegido y te deja elegir dónde guardarlo.'
        : 'Se crea una COPIA del archivo del periodo y te deja elegir dónde guardarla. El plan original no se toca.';
}

/**
 * 📦1193 · Abrir y cerrar el modal (la misma capa del tablero: la capa se
 * abre con la clase is-open).
 */
function _abrirOverlay(modal) {
    if (!modal) return;
    modal.classList.add('is-open');
}

function _cerrarOverlay(modal) {
    if (!modal) return;
    modal.classList.remove('is-open');
}

function _cerrarModalExportar() {
    const modal = document.getElementById('plan-export');
    if (!modal) return;
    document.removeEventListener('keydown', _escapeExportar);
    _cerrarOverlay(modal);
}

/**
 * 📦1192 · Lo que el owner eligió: los periodos marcados y el formato.
 */
function _seleccionExportar() {
    const anios = [];
    document.querySelectorAll('#plan-export-years .kair-year.is-sel').forEach(function (t) {
        const anio = t.getAttribute('data-anio');
        if (anio) anios.push(anio);
    });
    const formatoEl = document.querySelector('#plan-export-formatos .kair-year.is-sel');
    return { anios: anios, formato: formatoEl ? (formatoEl.getAttribute('data-formato') || 'excel') : 'excel' };
}

/**
 * 📦1192 · La exportación en sí. El Excel se COPIA (el archivo del plan,
 * con el diálogo de guardado de la app) y el PDF lo arma la pantalla del
 * Informe Gerencial, que es la que sabe leer el dato y calcularlo.
 */
async function _exportarSeleccion() {
    const sel = _seleccionExportar();
    if (!sel.anios.length) {
        _kairToast('Elige al menos un periodo para exportar.', 'warning');
        return;
    }
    _log('exportar: periodos=' + sel.anios.join(',') + ' formato=' + sel.formato);
    _cerrarModalExportar();
    _botonExportar('ocupado');
    try {
        if (sel.formato === 'pdf') {
            await _exportarInformePdf(sel.anios);
            return;
        }
        await _exportarExcel(_planes, sel.anios);
    } catch (error) {
        _log('exportar: error -> ' + (error && error.message));
        await _aviso('No se pudo exportar',
            (error && error.message) || 'Ocurrió un error inesperado.',
            'error');
    } finally {
        _botonExportar('libre');
    }
}

/**
 * 📦1192 · Copia del archivo del plan a donde el owner elija. La copia la
 * hace el proceso principal (download-document trae los bytes y
 * upload-document los escribe); el original NO se toca.
 */
async function _exportarExcel(planes, anios) {
    const api = window.electronAPI;
    if (!api || typeof api.downloadDocument !== 'function' || typeof api.showSaveDialog !== 'function') {
        await _aviso('No se pudo exportar',
            'El puente con el proceso principal no está disponible en esta ventana.',
            'error');
        return;
    }

    showLoading('Exportando ' + anios.length + (anios.length === 1 ? ' periodo' : ' periodos') + '...');
    let exportados = 0;
    for (const anio of anios) {
        try {
            /* 📦1195 · La ruta se pide por el PUENTE DIRECTO (api.getFilePath):
               el postMessage depende de que otro lo atienda y de que el
               requestId coincida; si eso falla, el await queda colgado y el
               clic se queda mudo (trampa 407). */
            const fp = await api.getFilePath({
                directory: planes.subPath,
                fileName: planes.archivos[anio]
            });
            if (!fp || !fp.success || !fp.path) {
                throw new Error('No se encontró el archivo del plan ' + anio + '.');
            }
            _log('exportar: leyendo ' + fp.path);

            const leido = await api.downloadDocument(fp.path);
            if (!leido || !leido.success) {
                throw new Error((leido && leido.error) || 'No se pudo leer el archivo del plan ' + anio + '.');
            }

            const destino = await api.showSaveDialog({
                title: 'Guardar el plan ' + anio,
                defaultPath: planes.subPath + '\\' + _nombreExportado(planes.archivos[anio]),
                filters: [{ name: 'Excel', extensions: ['xlsx', 'xls'] }]
            });
            if (!destino) {
                _log('exportar: ' + anio + ' cancelado por el usuario');
                _kairToast('Exportación del plan ' + anio + ' cancelada.', 'info');
                continue;
            }

            const nombre = String(destino).split(/[\\/]/).pop();
            const carpeta = String(destino).slice(0, String(destino).length - nombre.length);
            /* 📦1192 · El original NO se toca: si el destino es el mismo
               archivo del plan, no se escribe nada y se avisa. */
            if (_mismaRuta(destino, fp.path)) {
                _kairToast('No se exportó: el destino es el mismo archivo del plan. Elige otro nombre.', 'warning');
                continue;
            }
            const escrito = await api.uploadDocument({
                fileName: nombre,
                base64Data: leido.base64Data,
                destinationPath: carpeta
            });
            if (!escrito || !escrito.success) {
                throw new Error((escrito && escrito.error) || 'No se pudo guardar el archivo.');
            }
            exportados++;
            _log('exportar: ' + anio + ' guardado en ' + destino);
            _kairToast('Plan ' + anio + ' exportado en ' + carpeta, 'success');
        } catch (error) {
            console.error('[plan-home] Error exportando el plan ' + anio + ':', error);
            await _aviso('No se pudo exportar el plan ' + anio,
                error.message || 'Ocurrió un error inesperado.',
                'error');
        }
    }
    hideLoading();
    if (exportados > 1) {
        _kairToast('Se exportaron ' + exportados + ' periodos.', 'success');
    }
}

/**
 * 📦1192 · El nombre con el que se ofrece la COPIA. Nunca es el nombre del
 * plan: el proceso principal SOBRESCRIBE el archivo si ya existe, así que
 * ofrecer el original por defecto corría el riesgo de reescribir el plan
 * del cliente (y de avisar "exportado" cuando lo que se hizo fue pisarlo).
 */
function _nombreExportado(archivo) {
    const s = String(archivo || '');
    const i = s.lastIndexOf('.');
    if (i <= 0) return s + ' (copia)';
    return s.slice(0, i) + ' (copia)' + s.slice(i);
}

/**
 * 📦1192 · Dos rutas son la misma si apuntan al mismo archivo (el diálogo
 * y el proceso principal pueden usar "/" o "\").
 */
function _mismaRuta(a, b) {
    const n = function (x) { return String(x || '').replace(/\//g, '\\').trim().toLowerCase(); };
    return n(a) === n(b);
}

/**
 * 📦1192 · El PDF lo arma la pantalla del Informe Gerencial (es la que
 * tiene el dato y el cálculo): se le pide un PDF por cada periodo.
 */
async function _exportarInformePdf(anios) {
    if (window.planPortalComponent && window.planPortalComponent.enterInformeGerencial) {
        await window.planPortalComponent.enterInformeGerencial(anios);
        return;
    }
    await _aviso('No se pudo exportar',
        'El módulo del Informe Gerencial no está disponible en esta ventana.',
        'error');
}
/**
 * Abrir presupuesto
 */
function openPresupuesto() {
    _aviso('Presupuesto Asignado', 'Esta acción abrirá el módulo de gestión presupuestal.', 'info');
}

/**
 * 📦1191 · Clonar el periodo: el modal es el de la app (KairConfirm) y la
 * copia la hace el proceso principal con 'duplicate-budget-file', que es el
 * mismo camino que usa el tablero (y no un read/write de Excel con un nombre
 * fijo que en la carpeta del cliente nunca existió).
 */
async function clonePlan() {
    let planes = null;
    try {
        planes = await detectarPlanes();
        _planes = planes;
    } catch (error) {
        console.error('[plan-home] Error detectando los planes:', error);
        await _aviso('No se pudo leer el Plan de Trabajo',
            'No se encontró la carpeta del submódulo o no se pudo leer.\n\nDetalle: ' + error.message,
            'error');
        return;
    }

    if (!planes.anios.length) {
        await _aviso('No hay plan de trabajo para clonar',
            'En la carpeta del submódulo no hay ningún archivo Excel de Plan de Trabajo. Importa un plan primero y vuelve a intentar.',
            'warning');
        return;
    }

    /* 📦1193 · El owner elige el plan a clonar en el modal (el mismo
       selector de periodos del tablero). */
    _abrirModalClonar(planes);
}

/**
 * 📦1193 · El clon: el año que se eligió en el modal y el siguiente.
 */
async function _clonarSeleccion() {
    const planes = _planes;
    if (!planes || !planes.anios.length) return;

    const sel = document.querySelector('#plan-clonar-years .kair-year.is-sel');
    const origen = sel ? (sel.getAttribute('data-anio') || planes.anios[0]) : planes.anios[0];
    const destino = parseInt(origen, 10) + 1;
    const archivoOrigen = planes.archivos[origen];

    if (planes.archivos[String(destino)]) {
        _cerrarModalClonar();
        await _aviso('Ya existe el plan ' + destino,
            'En la carpeta ya está el archivo "' + planes.archivos[String(destino)] + '".\nNo se puede clonar encima de un plan existente.',
            'warning');
        return;
    }

    _cerrarModalClonar();
    showLoading('Clonando el plan ' + origen + ' → ' + destino + '...');
    try {
        const fp = await callParentAPI('get-file-path', {
            directory: planes.subPath,
            fileName: archivoOrigen
        });
        if (!fp.success) throw new Error('No se encontró la ruta del archivo origen.');

        const clon = await callParentAPI('duplicate-budget-file', {
            currentFilePath: fp.path,
            newYear: String(destino)
        });
        hideLoading();
        if (!clon.success) throw new Error(clon.error || 'No se pudo crear el archivo.');

        _kairToast('Plan ' + destino + ' creado: ' + clon.newFileName, 'success');
        await loadActiveYear();
    } catch (error) {
        hideLoading();
        console.error('[plan-home] Error clonando el plan:', error);
        await _aviso('No se pudo clonar el plan', error.message || 'Ocurrió un error inesperado.', 'error');
    }
}

/**
 * 📦1193 · El modal de clonar es el MISMO selector de periodos del tablero:
 * el owner elige el plan que va a clonar y el botón crea la copia con el
 * año siguiente. La nota del pie dice qué va a pasar antes de que pase.
 */
function _abrirModalClonar(planes) {
    const modal = document.getElementById('plan-clonar');
    const lista = document.getElementById('plan-clonar-years');
    if (!modal || !lista) return;

    lista.innerHTML = '';
    planes.anios.forEach(function (anio, i) {
        const tarjeta = document.createElement('button');
        tarjeta.type = 'button';
        tarjeta.className = 'kair-year' + (i === 0 ? ' is-sel' : '');
        tarjeta.setAttribute('data-anio', anio);
        tarjeta.innerHTML =
            '<span class="kair-year__ico">' + _SVG_DOC + '</span>' +
            '<b>' + _esc(anio) + '</b>' +
            '<small>' + _esc(planes.archivos[anio]) + '</small>' +
            '<span class="kair-year__check">' + _SVG_CHECK + '</span>';
        tarjeta.addEventListener('click', function () {
            lista.querySelectorAll('.kair-year').forEach(function (otra) {
                otra.classList.remove('is-sel');
            });
            tarjeta.classList.add('is-sel');
            _notaClonar(planes, anio);
        });
        lista.appendChild(tarjeta);
    });

    _notaClonar(planes, planes.anios[0]);
    _abrirOverlay(modal);
    _enlazarBotonesClonar();
    document.addEventListener('keydown', _escapeClonar);
    const btn = document.getElementById('plan-clonar-ok');
    if (btn) btn.focus();
}

/**
 * 📦1193 · La nota del pie dice qué va a pasar: qué archivo se copia y con
 * qué año.
 */
function _notaClonar(planes, anio) {
    const nota = document.getElementById('plan-clonar-note');
    if (!nota || !anio) return;
    const destino = parseInt(anio, 10) + 1;
    const nuevo = _nombreClonado(planes.archivos[anio], destino);
    nota.textContent = 'Esto creará una copia del plan ' + anio + ' con el año ' + destino +
        ': "' + nuevo + '". El archivo original no se toca.';
}

function _cerrarModalClonar() {
    document.removeEventListener('keydown', _escapeClonar);
    _cerrarOverlay(document.getElementById('plan-clonar'));
}

/**
 * Configuración de período
 */
function openConfigPeriodo() {
    _aviso('Configuración de Período',
        'Esta acción abrirá las opciones para configurar:\n• Días festivos\n• Horarios laborales\n• Ciclos de planificación',
        'info');
}

/**
 * 📦1190 · Informe Gerencial: abre su PROPIA pantalla (plan-informe.html).
 * Antes esto era un alert que no hacia nada (📦1183) y despues fue una
 * pestana dentro del tablero.
 */
function generateInforme() {
    if (window.planPortalComponent && window.planPortalComponent.enterInformeGerencial) {
        window.planPortalComponent.enterInformeGerencial();
    } else {
        _aviso('No se pudo abrir el Informe Gerencial', 'El módulo no está disponible en esta ventana.', 'error');
    }
}

/**
 * Abrir responsables
 */
function openResponsables() {
    _aviso('Gestión de Responsables',
        'Esta acción abrirá el módulo de asignación de responsables por áreas.',
        'info');
}

/**
 * Mostrar pantalla de carga
 */
function showLoading(message) {
    const overlay = document.createElement('div');
    overlay.id = 'loadingOverlay';
    overlay.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: var(--kair-canvas, rgba(251,252,251,0.96));
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        z-index: 9999;
    `;
    overlay.innerHTML = `
        <i class="fas fa-spinner fa-spin" style="font-size: 3rem; color: var(--kair-blue, #2057b8); margin-bottom: 1rem;"></i>
        <h2 style="font-family: var(--kair-font-display, 'Manrope'), sans-serif; color: var(--kair-ink, #14213d);">${message}</h2>
        <p style="color: var(--kair-muted, #748096);">Por favor espere...</p>
    `;
    document.body.appendChild(overlay);
}

/**
 * Ocultar pantalla de carga
 */
function hideLoading() {
    const overlay = document.getElementById('loadingOverlay');
    if (overlay) {
        overlay.remove();
    }
}

/**
 * Comunicarse con API del padre
 */
/* 📦1193 · Los botones de los dos modales (el HTML del portal ya está en el
   documento cuando este script se carga). */
/* 📦1195 · Los manejadores de los dos modales se enganchan al ABRIRLOS
   (_enlazarBotonesExportar / _enlazarBotonesClonar): engancharlos solo aqui,
   al cargar el script, dejaba al botón sin clic si el HTML se reinyectaba. */

/**
 * Comunicarse con API del padre
 */
function callParentAPI(type, payload) {
    return new Promise((resolve, reject) => {
        const requestId = `req-${Date.now()}-${Math.random()}`;

        const handleResponse = (event) => {
            if (event.origin !== 'file://' && event.source !== window.parent) {
                return;
            }

            const response = event.data;
            if (response.type === `${type}-response` && response.requestId === requestId) {
                window.removeEventListener('message', handleResponse);
                clearTimeout(cuenta);

                if (response.payload && response.payload.success) {
                    resolve(response.payload);
                } else {
                    reject(new Error(response.payload?.error || 'Unknown error'));
                }
            }
        };

        /* 📦1192 · Si el puente no responde, el await queda colgado para
           siempre y el clic se queda mudo (trampa 407). A los 15 segundos
           se avisa: un botón que no hace nada no puede quedarse en silencio. */
        const cuenta = setTimeout(function () {
            window.removeEventListener('message', handleResponse);
            reject(new Error('El proceso principal no respondió a tiempo (' + type + ').'));
        }, 15000);
        /* En Node (los tests) el timer suelto mantiene el proceso vivo: se suelta. */
        if (cuenta && typeof cuenta.unref === 'function') cuenta.unref();

        window.addEventListener('message', handleResponse);

        window.parent.postMessage({
            type: `${type}-request`,
            payload,
            requestId
        }, 'file://');
    });
}
