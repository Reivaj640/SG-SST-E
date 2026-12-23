// reportes-accidentes-viewer.js
// FURAT - Gestión de Reportes de Accidentes de Trabajo
// Submódulo 3.2.1 · K+AIR

// ═══════════════════════════════════════════════════════
// VARIABLES DE ESTADO
// ═══════════════════════════════════════════════════════

// === SHIM: KairSkeleton desde ventana padre si no esta definido localmente ===
// Los iframes no heredan los globales del padre automaticamente; este puente
// evita el error "KairSkeleton is not defined" en vistas cargadas dentro de iframes.
if (typeof window.KairSkeleton === 'undefined' && typeof parent !== 'undefined' && parent !== window && parent.window && parent.window.KairSkeleton) {
  window.KairSkeleton = parent.window.KairSkeleton;
}

let currentDocument = null;
let currentZoom = 'auto';
let currentOrientation = 'vertical';
let currentFolderPath = '';
let pathHistory = [];
let allFolders = [];
let allFiles = [];
// 📦1171 — Los FURAT que se escanearon en disco. La lista viaja al main para
// que lea los PDF y el Análisis tenga datos; se guarda acá para no perderla
// cuando se refresca solo el Análisis.
var furatFilePaths = [];
let filteredFiles = [];
let currentView = 'dashboard';
let activeFolder = null;
let searchQuery = '';
let filterYear = '';
let filterMonth = '';

// 📦658 — Estado del upload (archivo seleccionado + form)
let uploadState = {
  file: null,           // File object del navegador
  fileBase64: null,     // Representación base64 lista para enviar
  fileExt: '',          // .pdf, .xlsx, .docx, etc
  fileType: '',         // MIME type
  fileSize: 0,          // bytes
  modalOpen: false
};

// 📦660 — Metadata cacheada de la DB (mapeada por filePath)
// Se carga en loadLibrary() para enriquecer las cards/documentos con chips de gravedad/tipo/área
let libraryMetadata = {};

// ═══════════════════════════════════════════════════════
// COMUNICACIÓN CON PADRE (postMessage bridge)
// ═══════════════════════════════════════════════════════

function callParentAPI(type, payload) {
    console.log(`[FURAT][callParentAPI] Enviando: ${type}`, payload);
    return new Promise((resolve, reject) => {
        const requestId = `furat-req-${Date.now()}-${Math.random()}`;

        const handleResponse = (event) => {
            if (event.source !== window.parent) return;
            const response = event.data;
            if (response.requestId === requestId) {
                window.removeEventListener('message', handleResponse);
                console.log(`[FURAT][callParentAPI] Respuesta: ${type}`, response);
                if (response.payload && response.payload.success) {
                    resolve(response.payload);
                } else {
                    // 📦1252-fix — El main devuelve el error como {code, message}: si
                    // se pasa el objeto tal cual, el Error queda como "[object Object]".
                    // Se toma el mensaje (o el codigo) para que el usuario lea la causa.
                    const errorCrudo = (response.payload && response.payload.error) || 'Error desconocido';
                    const errorMsg = (typeof errorCrudo === 'string')
                        ? errorCrudo
                        : (errorCrudo.message || errorCrudo.code || 'Error desconocido');
                    reject(new Error(errorMsg));
                }
            }
        };

        window.addEventListener('message', handleResponse);
        window.parent.postMessage({ type: `${type}-request`, payload, requestId }, '*');
    });
}

// ═══════════════════════════════════════════════════════
// INICIALIZACIÓN
// ═══════════════════════════════════════════════════════

document.addEventListener('DOMContentLoaded', function() {
    console.log('[FURAT] DOMContentLoaded - Inicializando viewer');
    setupEventListeners();
    loadDashboard();
});

function setupEventListeners() {
    // Header
    document.getElementById('backBtn').addEventListener('click', () => {
        window.parent.postMessage({ type: 'back-to-module-request' }, '*');
    });

    // Tabs (📦678 — antes .kair-header__tab, ahora .em-tab del patrón 3.1.4)
    document.querySelectorAll('.em-tab').forEach(tab => {
        tab.addEventListener('click', () => switchView(tab.dataset.view));
    });


    // 📦680 — Botón "Agregar período" + modal de crear carpeta
    setupCreateFolderModal();

    // 📦1169 — Pies de las 4 cards del Resumen
    setupFuratKpiFeet();
    setupSinRadicar();

    // 📦1253 — El panel de la consulta automatica (el engranaje).
    setupAutoSinRadicar();

    // 📦1169 · No hay listener de resize: con el viewBox FIJO de la
    // referencia, la curva escala sola con el ancho (es el CSS el que
    // estira el SVG), asi que no hay nada que repintar.

    // 📦679 — Hero del dashboard eliminado. La subida se hace desde la drop
    // zone de la biblioteca, y la exploración desde el tab "Biblioteca" del header.
    // 📦677 — Botón "Subir FURAT" del header eliminado (uploadCta).

    // 📦658 — Drop zone (Biblioteca): drag & drop + click → file picker
    setupDropZone();
    // 📦670 — Drop zone sigue al mouse sobre cada folder card
    setupCardDropzone();

    // 📦658 — Modal de upload: cerrar, cancelar, submit
    setupUploadModal();

    // 📦686 — Modal de preview (kair-fv-modal, mismo patrón que Bandeja Integrada).
    // - Click en el botón cerrar
    // - Click fuera del modal (sobre el overlay)
    // - Tecla ESC
    var fvOverlay  = document.getElementById('fv-overlay');
    var fvCloseBtn = document.getElementById('fv-close-btn');
    var fvModal    = fvOverlay ? fvOverlay.querySelector('.kair-fv-modal') : null;
    if (fvCloseBtn) fvCloseBtn.addEventListener('click', closeFuratPreview);
    if (fvOverlay && fvModal) {
        fvOverlay.addEventListener('click', function (e) {
            // Solo cerrar si el click fue directamente sobre el overlay (no sobre el modal)
            if (e.target === fvOverlay) closeFuratPreview();
        });
    }
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && fvOverlay && !fvOverlay.hasAttribute('hidden')) {
            closeFuratPreview();
        }
    });

    // Dashboard
    // (los handlers de year bars y recent reports se configuran al renderizar)

    // Library - Search
    const searchInput = document.getElementById('searchInput');
    const searchClear = document.getElementById('searchClear');
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.toLowerCase();
        searchClear.style.display = searchQuery ? 'block' : 'none';
        applyFiltersAndRender();
    });
    searchClear.addEventListener('click', () => {
        searchQuery = '';
        searchInput.value = '';
        searchClear.style.display = 'none';
        applyFiltersAndRender();
    });

    // Library - Filters (chips de año, click delegation)
    var filterChips = document.getElementById('filterChips');
    if (filterChips) {
        filterChips.addEventListener('click', (e) => {
            var chip = e.target.closest('.furat-chip');
            if (!chip) return;
            var year = chip.getAttribute('data-year') || '';
            filterYear = year;
            updateActiveFilterChip();
            applyFiltersAndRender();
        });
    }

    // Library - Breadcrumb (V2): solo se usa #breadcrumbInline (dentro del card unificado)
    // 📦667 — El breadcrumb standalone de la raíz fue eliminado.
    var breadcrumbInlineEl = document.getElementById('breadcrumbInline');
    if (breadcrumbInlineEl) {
        breadcrumbInlineEl.addEventListener('click', (e) => {
            var btn = e.target.closest('.furat-breadcrumb-v2__root, .furat-breadcrumb-v2__item');
            if (btn && typeof btn.dataset.path !== 'undefined') {
                navigateToPath(btn.dataset.path);
            }
        });
    }

    // Library - Folder clicks (V2)
    document.getElementById('folderList').addEventListener('click', (e) => {
        var folderCard = e.target.closest('.furat-folder-card-v2');
        if (folderCard) selectFolder(folderCard.dataset.path);
    });

    // 📦692 — Context menu en folder cards (click derecho)
    document.getElementById('folderList').addEventListener('contextmenu', (e) => {
        var folderCard = e.target.closest('.furat-folder-card-v2');
        if (!folderCard) return;
        e.preventDefault();
        var folder = {
            name: folderCard.dataset.name || folderCard.dataset.path.split(/[\\/]/).pop(),
            path: folderCard.dataset.path,
            count: parseInt(folderCard.dataset.count || '0', 10)
        };
        showFolderContextMenu(e.clientX, e.clientY, folder);
    });

    // Click fuera cierra el context menu
    document.addEventListener('click', (e) => {
        var menu = document.getElementById('folderContextMenu');
        if (menu && menu.classList.contains('is-visible') && !menu.contains(e.target)) {
            hideFolderContextMenu();
        }
    });

    // 📦692 — Setup de los botones del context menu
    setupFolderContextMenuHandlers();

    // 📦692 — Setup del modal de delete folder
    setupDeleteFolderModal();

    // 📦693 — Setup del modal de editar metadata + context menu de PDFs
    setupEditMetadataModal();
    setupDocumentContextMenu();
    // 📦1170 — Botón "Extraer datos" de la Biblioteca (lee los PDF)
    setupFuratExtraccion();

    // 📦692-fix — Breadcrumb clicks (jerárquico, soporta navegación multi-nivel)
    document.getElementById('breadcrumbInline').addEventListener('click', (e) => {
        var crumb = e.target.closest('.furat-breadcrumb-v2__root, .furat-breadcrumb-v2__item');
        if (!crumb) return;
        var targetPath = crumb.dataset.path || null;
        if (targetPath === null || targetPath === '') {
            // Click en "Todos los Reportes" → ir a la raíz
            navigateToPath(null);
        } else {
            navigateToPath(targetPath);
        }
    });

    // Library - Document clicks (V2: tabla)
    document.getElementById('documentList').addEventListener('click', (e) => {
        var tr = e.target.closest('tr[data-path]');
        if (!tr) return;
        var path = tr.dataset.path;
        var actionBtn = e.target.closest('[data-action]');
        if (actionBtn) {
            e.stopPropagation();
            var action = actionBtn.getAttribute('data-action');
            if (action === 'download') downloadDocumentFromCard(path);
            else if (action === 'view') selectDocument(path);
            // 📦1170 — Editar la metadata del reporte (el extractor deja el formulario listo)
            else if (action === 'metadata') furatEditarMetadataDeFila(path);
        } else {
            selectDocument(path);
        }
    });

    // Library - View toggle (lista/cards) — solo toggle visual, no implementado
    // (La vista por defecto es tabla, que es la más útil. El toggle es decorativo.)
    var viewListBtn = document.getElementById('viewListBtn');
    var viewGridBtn = document.getElementById('viewGridBtn');
    if (viewListBtn && viewGridBtn) {
        viewListBtn.classList.add('furat-btn--active');
        viewListBtn.addEventListener('click', function () {
            viewListBtn.classList.add('furat-btn--active');
            viewGridBtn.classList.remove('furat-btn--active');
        });
        viewGridBtn.addEventListener('click', function () {
            viewGridBtn.classList.add('furat-btn--active');
            viewListBtn.classList.remove('furat-btn--active');
            showNotification('Vista cuadrícula disponible en una próxima fase', 'info');
        });
    }

    // 📦673 — Listeners del VIEWER eliminados (el tab "Visor" fue removido en Fase 1).
    // Antes estos listeners tiraban TypeError porque los elementos ya no existen
    // y abortaban el setupEventListeners a mitad de camino. Ahora están limpios.
}

// ═══════════════════════════════════════════════════════
// NAVEGACIÓN DE VISTAS
// ═══════════════════════════════════════════════════════

function switchView(viewName) {
    console.log(`[FURAT] Switching view to: ${viewName}`);
    currentView = viewName;

    // Update tabs (📦678 — em-tab del patrón 3.1.4)
    document.querySelectorAll('.em-tab').forEach(tab => {
        tab.classList.toggle('em-tab--active', tab.dataset.view === viewName);
    });

    // Update views
    document.querySelectorAll('.furat-view').forEach(view => {
        view.classList.remove('furat-view--active');
    });
    const targetView = document.getElementById(`view${viewName.charAt(0).toUpperCase() + viewName.slice(1)}`);
    if (targetView) targetView.classList.add('furat-view--active');

    // Load data for the view
    if (viewName === 'dashboard') loadDashboard();
    else if (viewName === 'library') loadLibrary();
}

// ═══════════════════════════════════════════════════════
// DASHBOARD
// ═══════════════════════════════════════════════════════

async function loadDashboard() {
    console.log('[FURAT] Loading dashboard');
    showDashboardLoading();

    try {
        const result = await callParentAPI('furat-get-dashboard-data', getModuleParams());
        console.log('[FURAT] Dashboard data loaded:', result);

        renderDashboardStats(result.stats);
        renderYearBars(result.yearDistribution);
        renderRecentReports(result.recentReports);

        // 📦1171 — La lista de FURAT que se acaba de escanear viaja al main:
        // allá se leen del PDF los que no tienen ficha guardada y así el
        // Análisis (las 4 gráficas de abajo) tiene datos.
        furatFilePaths = (result && Array.isArray(result.furatFiles)) ? result.furatFiles : [];

        // 📦659 — Cargar analytics (Fase 3). No bloquea el render principal.
        loadAnalytics(furatFilePaths);
    } catch (error) {
        console.error('[FURAT] Error loading dashboard:', error);
        showDashboardError(error.message);
    }
}

// 📦659 — Fase 3: Carga analytics y dispara los 4 charts
async function loadAnalytics(filePaths) {
    try {
        var params = getModuleParams();
        // 📦1171 — La lista de FURAT del disco. El main lee del PDF los que no
        // tienen ficha guardada y arma el Análisis con las DOS fuentes.
        var lista = (Array.isArray(filePaths) && filePaths.length) ? filePaths : (furatFilePaths || []);
        var result = await callParentAPI('furat-get-analytics', {
            companyName: params.companyName,
            filePaths: lista
        });
        if (!result || !result.analytics) return;
        var analytics = result.analytics;
        // 📦1169 · La analytics es la que trae la fecha real del accidente:
        // de ahi salen el chip y la curva de las cards.
        furatKpiState.analytics = analytics;
        renderFuratCards();
        var withMeta = analytics.withMetadata || 0;
        var fuentes = analytics.sources || { guardadas: 0, leidas: 0 };
        var guardadas = fuentes.guardadas || 0;
        var leidas = fuentes.leidas || 0;
        var hint = document.getElementById('analyticsHint');
        if (hint) {
            if (withMeta === 0) {
                hint.textContent = (guardadas + leidas) > 0
                    ? 'No se pudo leer el dato de accidente de los FURAT'
                    : 'Sin datos todavía — subí un FURAT o revisá los que ya tenés';
            } else {
                var base = 'Basado en ' + withMeta + ' reporte' + (withMeta === 1 ? '' : 's');
                var origen = [];
                if (guardadas > 0) origen.push(guardadas + ' con ficha guardada');
                if (leidas > 0) origen.push(leidas + ' leídos del PDF');
                hint.textContent = origen.length ? base + ' · ' + origen.join(' · ') : base;
            }
        }
        renderMonthlyTrend(analytics.monthlyTrend, withMeta);
        renderByType(analytics.byType, withMeta);
        renderBySeverity(analytics.bySeverity, withMeta);
        renderByArea(analytics.byArea, withMeta);
    } catch (e) {
        console.warn('[FURAT] Error en loadAnalytics:', e);
    }
}

function renderChartEmpty(chartId, icon, title, text) {
    var el = document.getElementById(chartId);
    if (!el) return;
    el.innerHTML = '<div class="furat-chart-empty">' +
        '<div class="furat-chart-empty__icon"><i class="fas ' + icon + '"></i></div>' +
        '<p class="furat-chart-empty__title">' + escapeHtml(title) + '</p>' +
        '<p class="furat-chart-empty__text">' + escapeHtml(text) + '</p>' +
        '</div>';
}

function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

// 📦687 — Helper para el ribbon de "análisis preliminar".
// Lo extraje a una función para que sea fácil cambiar el texto y para
// garantizar que el HTML sea consistente entre los 4 charts.
function buildChartPreliminarRibbon() {
    return '<div class="furat-chart-preliminar">' +
        '<i class="fas fa-info-circle"></i>' +
        '<span>Análisis preliminar · subí más FURATs con metadata para ver tendencias</span>' +
        '</div>';
}

// 📦687-fix — Helper que agrega el ribbon SOLO si no hay uno ya en el HTML.
// Bug conocido: `renderBySeverity` se llama 2 veces, lo que produce 2 ribbons.
// Este guard evita la duplicación a nivel JS (más robusto que el CSS-only fix).
function appendPreliminarRibbonIfMissing(html, withMetadata) {
    if (withMetadata === undefined || withMetadata <= 0 || withMetadata >= 3) return html;
    if (html.indexOf('furat-chart-preliminar') !== -1) return html;
    return html + buildChartPreliminarRibbon();
}

function renderMonthlyTrend(monthly, withMetadata) {
    var el = document.getElementById('chartMonthlyTrend');
    if (!el || !monthly || monthly.length === 0) {
        return renderChartEmpty('chartMonthlyTrend', 'fa-chart-line', 'Sin datos', 'Ningún FURAT tiene fecha de accidente para graficar la tendencia.');
    }
    var maxCount = Math.max.apply(null, monthly.map(function (m) { return m.count; })) || 1;

    // 📦687 — Versión mejorada: LÍNEA con PUNTOS (en lugar de barras).
    // Los meses con data tienen un punto prominente + label del valor.
    // Los meses sin data son puntos pequeños vacíos en la línea base.
    var chartHeight = 130; // px (espacio para la línea)
    var widthPct = 100 / monthly.length;

    // Construir el path SVG para la línea
    var points = monthly.map(function (m, idx) {
        var xPct = (idx + 0.5) * widthPct;
        var yPx = m.count > 0 ? chartHeight - (m.count / maxCount) * (chartHeight - 30) - 15 : chartHeight - 5;
        return { xPct: xPct, yPx: yPx, count: m.count, label: m.label, idx: idx };
    });

    // Construir path "M x0 y0 L x1 y1 L x2 y2 ..."
    var pathD = points.map(function (p, i) {
        return (i === 0 ? 'M' : 'L') + ' ' + p.xPct + ' ' + p.yPx;
    }).join(' ');

    // 📦687 — Envolver en __main para que el ribbon no se superponga con el chart
    var html = '<div class="furat-chart-trend__main">';
    html += '  <div class="furat-chart-trend__baseline" aria-hidden="true"></div>';
    html += '  <svg class="furat-chart-trend__line" viewBox="0 0 100 ' + chartHeight + '" preserveAspectRatio="none" aria-hidden="true">';
    html += '    <path d="' + pathD + '" fill="none" stroke="var(--furat-primary)" stroke-width="1.5" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round"/>';
    html += '  </svg>';

    monthly.forEach(function (m, idx) {
        var isLatest = idx === monthly.length - 1;
        var pointClass = 'furat-chart-trend__point' + (m.count > 0 ? ' furat-chart-trend__point--has-data' : ' furat-chart-trend__point--empty') + (isLatest ? ' furat-chart-trend__point--latest' : '');
        html += '<div class="furat-chart-trend__col" title="' + escapeHtml(m.label) + ': ' + m.count + '">';
        if (m.count > 0) {
            html += '  <span class="furat-chart-trend__count">' + m.count + '</span>';
        }
        html += '  <span class="' + pointClass + '"></span>';
        html += '  <span class="furat-chart-trend__label">' + escapeHtml(m.label) + '</span>';
        html += '</div>';
    });
    html += '</div>';

    // Ribbon "análisis preliminar" cuando hay < 3 reportes con metadata
    html = appendPreliminarRibbonIfMissing(html, withMetadata);

    el.innerHTML = html;
}

function renderByType(byType, withMetadata) {
    var el = document.getElementById('chartByType');
    var keys = byType ? Object.keys(byType) : [];
    if (!el || keys.length === 0) {
        return renderChartEmpty('chartByType', 'fa-exclamation-triangle', 'Sin datos', 'Ningún FURAT tiene un tipo de accidente legible.');
    }
    var TYPE_LABELS = {
        caida: 'Caída', golpe: 'Golpe', atrapamiento: 'Atrapamiento',
        corte: 'Corte/Herida', quemadura: 'Quemadura', esfuerzo: 'Esfuerzo físico',
        exposicion: 'Exposición', otro: 'Otro'
    };
    var maxCount = Math.max.apply(null, keys.map(function (k) { return byType[k]; })) || 1;
    // Ordenar desc por count
    keys.sort(function (a, b) { return byType[b] - byType[a]; });
    var html = '';
    keys.forEach(function (k) {
        var count = byType[k];
        var pct = (count / maxCount) * 100;
        var label = TYPE_LABELS[k] || k;
        html += '<div class="furat-chart-bars__row">';
        html += '  <span class="furat-chart-bars__label" title="' + escapeHtml(label) + '">' + escapeHtml(label) + '</span>';
        html += '  <div class="furat-chart-bars__track"><div class="furat-chart-bars__fill" style="width: ' + Math.max(pct, 4) + '%"></div></div>';
        html += '  <span class="furat-chart-bars__count">' + count + '</span>';
        html += '</div>';
    });
    // Ribbon "análisis preliminar" cuando hay < 3 reportes con metadata
    html = appendPreliminarRibbonIfMissing(html, withMetadata);
    el.innerHTML = html;
}

function renderBySeverity(bySeverity, withMetadata) {
    var el = document.getElementById('chartBySeverity');
    var keys = bySeverity ? Object.keys(bySeverity) : [];
    if (!el || keys.length === 0) {
        return renderChartEmpty('chartBySeverity', 'fa-heartbeat', 'Sin datos', 'Ningún FURAT tiene una gravedad legible.');
    }
    var SEVERITY_LABELS = {
        leve: 'Leve', moderado: 'Moderado', grave: 'Grave', mortal: 'Mortal'
    };
    var SEVERITY_ORDER = ['leve', 'moderado', 'grave', 'mortal'];
    // Ordenar por orden predefinido
    var orderedKeys = SEVERITY_ORDER.filter(function (k) { return keys.indexOf(k) !== -1; });
    orderedKeys = orderedKeys.concat(keys.filter(function (k) { return SEVERITY_ORDER.indexOf(k) === -1; }));

    var total = orderedKeys.reduce(function (sum, k) { return sum + bySeverity[k]; }, 0);
    if (total === 0) {
        return renderChartEmpty('chartBySeverity', 'fa-heartbeat', 'Sin datos', 'Ningún FURAT tiene una gravedad legible.');
    }
    var html = '<div class="furat-chart-severity__stacked">';
    orderedKeys.forEach(function (k) {
        var count = bySeverity[k];
        var pct = (count / total) * 100;
        if (count === 0) return;
        html += '<div class="furat-chart-severity__seg furat-chart-severity__seg--' + escapeHtml(k) + '" style="width: ' + pct + '%" title="' + escapeHtml(SEVERITY_LABELS[k] || k) + ': ' + count + ' (' + Math.round(pct) + '%)">' + count + '</div>';
    });
    html += '</div>';
    html += '<div class="furat-chart-severity__legend">';
    orderedKeys.forEach(function (k) {
        if (bySeverity[k] === 0) return;
        html += '<span class="furat-chart-severity__legend-item">';
        html += '  <span class="furat-chart-severity__legend-dot furat-chart-severity__seg--' + escapeHtml(k) + '" style="background: var(--furat-severity-' + escapeHtml(k) + ', ' + (
            k === 'leve' ? 'var(--furat-success)' :
            k === 'moderado' ? '#f59e0b' :
            k === 'grave' ? 'var(--furat-danger)' : '#7c2d12'
        ) + ');"></span>';
        html += '  ' + escapeHtml(SEVERITY_LABELS[k] || k) + ' (' + bySeverity[k] + ')';
        html += '</span>';
    });
    html += '</div>';
    // Ribbon "análisis preliminar" cuando hay < 3 reportes con metadata
    html = appendPreliminarRibbonIfMissing(html, withMetadata);
    el.innerHTML = html;
}

function renderByArea(byArea, withMetadata) {
    var el = document.getElementById('chartByArea');
    if (!el || !byArea || byArea.length === 0) {
        return renderChartEmpty('chartByArea', 'fa-map-marker-alt', 'Sin datos', 'Ningún FURAT tiene un área legible.');
    }
    var maxCount = byArea[0].count || 1;
    var html = '';
    byArea.slice(0, 5).forEach(function (item) {
        var pct = (item.count / maxCount) * 100;
        html += '<div class="furat-chart-bars__row">';
        html += '  <span class="furat-chart-bars__label" title="' + escapeHtml(item.area) + '">' + escapeHtml(item.area) + '</span>';
        html += '  <div class="furat-chart-bars__track"><div class="furat-chart-bars__fill" style="width: ' + Math.max(pct, 4) + '%"></div></div>';
        html += '  <span class="furat-chart-bars__count">' + item.count + '</span>';
        html += '</div>';
    });
    // Ribbon "análisis preliminar" cuando hay < 3 reportes con metadata
    html = appendPreliminarRibbonIfMissing(html, withMetadata);
    el.innerHTML = html;
}

function getModuleParams() {
    const urlParams = new URLSearchParams(window.location.search);
    return {
        companyName: urlParams.get('company') || '',
        moduleName: urlParams.get('module') || '',
        submoduleName: urlParams.get('submodule') || ''
    };
}

function showDashboardLoading() {
    document.getElementById('statTotal').textContent = '—';
    document.getElementById('statCurrentYear').textContent = '—';
    document.getElementById('statCurrentMonth').textContent = '—';
    document.getElementById('statFolders').textContent = '—';
    // 📦1169 · Los chips y las curvas también vuelven a su estado de espera.
    ['chipTotal', 'chipYear', 'chipMonth', 'chipFolders'].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.textContent = '—';
    });
    ['sparkTotal', 'sparkYear', 'sparkMonth', 'sparkFolders'].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.innerHTML = '';
    });
    document.getElementById('yearBars').innerHTML = `
        <div class="furat-empty-state">
            <i class="fas fa-chart-bar"></i>
            <p>Cargando distribución por año...</p>
        </div>`;
    document.getElementById('recentReports').innerHTML = `
        <div class="furat-empty-state">
            <i class="fas fa-inbox"></i>
            <p>Cargando reportes recientes...</p>
        </div>`;
    // 📦679 — Hero del dashboard eliminado, ya no se actualiza.
}

// ═══════════════════════════════════════════════════════════════
// 📦1169 · LAS CARDS v2 (card dentro de card)
// ═══════════════════════════════════════════════════════════════
// El VALOR de cada card es el dato de siempre (los archivos y las carpetas).
// El CHIP y la CURVA salen de la metadata (furat_metadata): es la única
// fuente con la fecha real del accidente, y el chip lo dice ("N con ficha"),
// así las dos fuentes no se mezclan sin que se note.
//
// La curva es un SVG nativo (design_system 5.8): viewBox fijo (200x34) y el
// CSS pone width:100% + height:auto, así la curva llena el ancho sin
// deformarse. SIN DATO NO HAY CURVA: se dibuja la línea de puntos (la base),
// nunca un 0 inventado (el mismo criterio de las cards de la Selección).
var furatKpiState = { stats: null, analytics: null, arl: null, arlError: false };
var FURAT_KPI_TONES = ['blue', 'green', 'amber', 'red', 'slate'];

// 📦1258 · Los meses, para la bajada de la card del mes.
var FURAT_MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio',
    'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

/** 📦1258 · "19/12/2026" -> { anio: 2026, mes: 11 }. Sin fecha legible: null. */
function furatFechaArl(valor) {
    var m = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/.exec(String(valor || '').trim());
    if (!m) return null;
    var mes = Number(m[2]) - 1;
    if (!(mes >= 0 && mes < 12)) return null;
    return { anio: Number(m[3]), mes: mes };
}

/**
 * 📦1258 · El resumen de la ULTIMA CONSULTA a la ARL (los accidentes sin
 * radicar): los del anio en curso, los del mes en curso y la serie de 12
 * meses. Sin consulta (o con la ultima corrida fallida) NO hay numero: la
 * card lo dice en vez de inventar un 0.
 */
function furatResumenArl() {
    var hoy = new Date();
    var anio = hoy.getFullYear();
    var mes = hoy.getMonth();
    var arl = furatKpiState.arl;
    var base = {
        hay: false, error: !!furatKpiState.arlError, anio: anio, mes: mes,
        delAnio: 0, delMes: 0, serie: null, fecha: ''
    };
    if (base.error || !arl || !arl.datos) return base;
    var items = Array.isArray(arl.datos.items) ? arl.datos.items : [];
    var serie = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    var delAnio = 0;
    var delMes = 0;
    items.forEach(function (it) {
        var f = furatFechaArl(it && it.fechaOcurrencia);
        if (!f || f.anio !== anio) return;
        delAnio++;
        serie[f.mes]++;
        if (f.mes === mes) delMes++;
    });
    base.hay = true;
    base.delAnio = delAnio;
    base.delMes = delMes;
    base.serie = serie;
    base.fecha = arl.fecha || '';
    return base;
}

function furatSpark(serie, id, alto) {
    // 📦1169 · La curva es la PLANA de la REFERENCIA (la "Seleccion y
    // Contratacion" de gestion humana): viewBox fijo de 200x12 y el CSS
    // con `width:100%` + `height:auto`, asi la curva escala sola con el
    // ancho y la card no crece (con una curva de 34 px el factor era 0,17
    // y la card crecia 25 px entre un iframe de 1280 y uno de 1800).
    var W = 200;
    var H = alto || 12, PADX = 4;
    var PADY = Math.max(2, Math.round(H * 0.147));
    var baseY = H - PADY;
    var vals = [];
    for (var i = 0; i < 12; i++) {
        var v = Number(serie && serie[i]);
        vals.push(isFinite(v) && v > 0 ? v : 0);
    }
    var max = Math.max.apply(null, vals);
    var uid = 'spk-furat-' + String(id || 'k').toLowerCase().replace(/[^a-z0-9]+/g, '-');

    // Sin dato: la línea de puntos, NO un 0 inventado.
    if (max <= 0) {
        return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="furat-kair-kpi__spark__svg" aria-hidden="true">' +
            '<line x1="0" y1="' + baseY + '" x2="' + W + '" y2="' + baseY + '" ' +
            'stroke="var(--furat-border)" stroke-width="1.5" stroke-dasharray="3 4" />' +
            '</svg>';
    }

    var pts = vals.map(function (v, i) {
        return {
            x: PADX + (i * (W - PADX * 2)) / 11,
            y: baseY - (v / max) * (baseY - PADY)
        };
    });

    var d = 'M ' + pts[0].x.toFixed(1) + ' ' + pts[0].y.toFixed(1);
    for (var j = 1; j < pts.length - 1; j++) {
        var mx = ((pts[j].x + pts[j + 1].x) / 2).toFixed(1);
        var my = ((pts[j].y + pts[j + 1].y) / 2).toFixed(1);
        d += ' Q ' + pts[j].x.toFixed(1) + ' ' + pts[j].y.toFixed(1) + ' ' + mx + ' ' + my;
    }
    var pen = pts[pts.length - 2];
    var last = pts[pts.length - 1];
    d += ' Q ' + pen.x.toFixed(1) + ' ' + pen.y.toFixed(1) + ' ' + last.x.toFixed(1) + ' ' + last.y.toFixed(1);

    var area = d + ' L ' + last.x.toFixed(1) + ' ' + baseY + ' L ' + pts[0].x.toFixed(1) + ' ' + baseY + ' Z';
    var rHalo = Math.max(3, H * 0.176);
    var rDot = Math.max(2, H * 0.094);

    return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="furat-kair-kpi__spark__svg" aria-hidden="true">' +
        '<defs><linearGradient id="' + uid + '" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="currentColor" stop-opacity="0.22" />' +
        '<stop offset="100%" stop-color="currentColor" stop-opacity="0" />' +
        '</linearGradient></defs>' +
        '<path class="furat-kair-kpi__spark__area" d="' + area + '" fill="url(#' + uid + ')" />' +
        '<path class="furat-kair-kpi__spark__line" d="' + d + '" fill="none" stroke="currentColor" stroke-width="2" ' +
        'stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" />' +
        '<line class="furat-kair-kpi__spark__guide" x1="' + last.x.toFixed(1) + '" y1="0" x2="' + last.x.toFixed(1) + '" y2="' + last.y.toFixed(1) + '" ' +
        'stroke="currentColor" stroke-width="1" stroke-dasharray="2 3" opacity="0.35" />' +
        '<circle class="furat-kair-kpi__spark__halo" cx="' + last.x.toFixed(1) + '" cy="' + last.y.toFixed(1) + '" r="' + rHalo.toFixed(1) + '" ' +
        'fill="currentColor" opacity="0.16" />' +
        '<circle class="furat-kair-kpi__spark__dot" cx="' + last.x.toFixed(1) + '" cy="' + last.y.toFixed(1) + '" r="' + rDot.toFixed(1) + '" ' +
        'fill="currentColor" />' +
        '</svg>';
}

// Cambia el tono (blue/green/amber/red/slate) de un chip o de una curva.
function _furatTono(el, clase, tono) {
    if (!el || !el.classList) return;
    FURAT_KPI_TONES.forEach(function (t) { el.classList.remove(clase + '--' + t); });
    el.classList.add(clase + '--' + (tono || 'slate'));
}

function _furatChip(id, texto, tono) {
    var el = document.getElementById(id);
    if (!el) return;
    el.textContent = texto;
    _furatTono(el, 'furat-kair-kpi__chip', tono);
}

function _furatSpark(id, serie, clave, tono) {
    var el = document.getElementById(id);
    if (!el) return;
    _furatTono(el, 'furat-kair-kpi__spark', tono);
    // La altura de la curva es la de la REFERENCIA (12 px, la plana).
    el.innerHTML = furatSpark(serie, clave, 12);
}

// 📦1169 · Las 4 cards del Resumen.
function renderFuratCards() {
    var s = furatKpiState.stats || {};
    var a = furatKpiState.analytics || {};
    // 📦1171 · El chip dice "con datos" (no "con ficha"): el dato puede venir de
    // la ficha GUARDADA o de lo LEÍDO del PDF. La línea de pista de abajo dice
    // de dónde salió cada reporte.
    var conDatos = a.withMetadata || 0;
    // 📦1258 · El AÑO y el MES ya no salen de la metadata de los archivos:
    // salen de la ULTIMA CONSULTA a la ARL (los accidentes sin radicar).
    var r = furatResumenArl();

    // 1 · Total FURAT (los archivos del módulo)
    var elTotal = document.getElementById('statTotal');
    if (elTotal) elTotal.textContent = s.total || '0';
    _furatChip('chipTotal', conDatos + ' con datos', conDatos > 0 ? 'blue' : 'slate');
    _furatSpark('sparkTotal', null, 'total', 'slate');

    // 2 · Accidentes del año — 📦1258 · el número sale de la última consulta a
    //     la ARL (los sin radicar del año en curso), con su curva de 12 meses.
    var elAnio = document.getElementById('statCurrentYear');
    var subAnio = document.getElementById('subYear');
    if (!r.hay) {
        if (elAnio) elAnio.textContent = '—';
        _furatChip('chipYear', r.error ? 'La última consulta falló' : 'Sin consultar', 'slate');
        if (subAnio) subAnio.textContent = r.error
            ? 'Consulta la ARL de nuevo para ver el dato'
            : 'Consulta la ARL para ver el dato';
        _furatSpark('sparkYear', null, 'anio', 'slate');
    } else {
        if (elAnio) elAnio.textContent = String(r.delAnio);
        _furatChip('chipYear', r.delAnio + ' sin radicar', r.delAnio > 0 ? 'green' : 'slate');
        if (subAnio) subAnio.textContent = String(r.anio) + ' · según la ARL';
        _furatSpark('sparkYear', r.serie, 'anio', r.delAnio > 0 ? 'green' : 'slate');
    }

    // 3 · Accidentes del mes — 📦1258 · SOLO se muestra si la ARL reporta un
    //     evento del mes en curso. Si no, la card queda VACIA: no hay nada que
    //     decir y no se inventa un 0 (ni se muestra un evento de otro mes).
    var elMes = document.getElementById('statCurrentMonth');
    var subMes = document.getElementById('subMonth');
    var cardMes = document.querySelector('[data-kpi="mes"]');
    var sparkMes = document.getElementById('sparkMonth');
    if (r.hay && r.delMes > 0) {
        if (elMes) elMes.textContent = String(r.delMes);
        _furatChip('chipMonth', r.delMes + ' sin radicar', 'blue');
        if (subMes) subMes.textContent = FURAT_MESES[r.mes] + ' ' + r.anio + ' · según la ARL';
        _furatSpark('sparkMonth', null, 'mes', 'blue');
        if (cardMes && cardMes.classList) cardMes.classList.remove('furat-kair-kpi--vacia');
    } else {
        if (elMes) elMes.textContent = '';
        _furatChip('chipMonth', '', 'slate');
        if (subMes) subMes.textContent = '';
        if (sparkMes) sparkMes.innerHTML = '';
        if (cardMes && cardMes.classList) cardMes.classList.add('furat-kair-kpi--vacia');
    }

    // 4 · Carpetas (períodos archivados)
    var elCarpetas = document.getElementById('statFolders');
    if (elCarpetas) elCarpetas.textContent = s.folders || '0';
    _furatChip('chipFolders', 'Por año', 'slate');
    _furatSpark('sparkFolders', null, 'carpetas', 'slate');
}

// 📦1169 · Los pies de las cards: dos cambian de pestaña (Biblioteca) y dos
// bajan a la sección que explica ese número (la distribución por año y la
// tendencia). El "bajar y marcar" es uno solo.
function setupFuratKpiFeet() {
    document.querySelectorAll('[data-kpi-foot]').forEach(function (btn) {
        btn.addEventListener('click', function () {
            var clave = btn.getAttribute('data-kpi-foot');
            if (clave === 'total' || clave === 'carpetas') { switchView('library'); return; }
            if (clave === 'anio') { furatIrA('#yearBars'); return; }
            if (clave === 'mes') { furatIrA('#chartMonthlyTrend'); }
        });
    });
}

// 📦1169 · Bajar a una sección y marcarla un instante.
function furatIrA(sel) {
    if (!sel) return;
    var el = document.querySelector(sel);
    if (!el) return;
    var cont = el.closest ? (el.closest('.furat-card') || el) : el;
    if (typeof el.scrollIntoView === 'function') {
        try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
        catch (e) { el.scrollIntoView(); }
    }
    if (!cont.classList || !cont.classList.add) return;
    cont.classList.add('furat-destacado');
    setTimeout(function () { cont.classList.remove('furat-destacado'); }, 1400);
}

function renderDashboardStats(stats) {
    // 📦1169 · Las 4 cards v2 se pintan desde aca. Los VALORES son los mismos
    // de siempre (los archivos y las carpetas): lo que cambia es la forma.
    furatKpiState.stats = stats || {};
    renderFuratCards();
    // 📦679 — Hero del dashboard eliminado, los KPIs resumen igual la info clave.
}

function renderYearBars(yearDistribution) {
    const container = document.getElementById('yearBars');
    if (!yearDistribution || yearDistribution.length === 0) {
        container.innerHTML = `
            <div class="furat-empty-state furat-empty-state--motivational">
                <div class="furat-empty-state__icon"><i class="fas fa-chart-bar"></i></div>
                <h3>Sin datos por año</h3>
                <p>Cuando subas tu primer FURAT, acá vas a ver la distribución histórica por año.</p>
            </div>`;
        return;
    }

    const maxCount = Math.max(...yearDistribution.map(y => y.count));

    container.innerHTML = yearDistribution.map(year => {
        const percent = maxCount > 0 ? (year.count / maxCount) * 100 : 0;
        return `
            <div class="furat-year-bar" data-year="${year.year}" role="button" tabindex="0" title="Click para filtrar la biblioteca por ${year.year}">
                <span class="furat-year-bar__label">${year.year}</span>
                <div class="furat-year-bar__track">
                    <div class="furat-year-bar__fill" style="width: ${percent}%"></div>
                </div>
                <span class="furat-year-bar__count">${year.count}</span>
            </div>`;
    }).join('');

    // Click en año para filtrar en biblioteca
    container.querySelectorAll('.furat-year-bar').forEach(bar => {
        const handler = () => {
            const year = bar.dataset.year;
            filterYear = year;
            // 📦660 — Activar el chip correspondiente (V2)
            updateActiveFilterChip();
            switchView('library');
        };
        bar.addEventListener('click', handler);
        bar.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handler();
            }
        });
    });
}

function renderRecentReports(reports) {
    const container = document.getElementById('recentReports');
    if (!reports || reports.length === 0) {
        container.innerHTML = `
            <div class="furat-empty-state furat-empty-state--motivational">
                <div class="furat-empty-state__icon"><i class="fas fa-inbox"></i></div>
                <h3>Sin reportes recientes</h3>
                <p>Cuando subas FURATs, los últimos 8 aparecerán acá para acceso rápido.</p>
            </div>`;
        return;
    }

    container.innerHTML = reports.map(report => {
        const ext = (report.name || '').split('.').pop().toLowerCase();
        const iconClass = ext === 'xls' || ext === 'xlsx' ? 'fa-file-excel'
                       : ext === 'doc' || ext === 'docx' ? 'fa-file-word'
                       : 'fa-file-pdf';
        return `
        <div class="furat-recent-item" data-path="${report.path}" role="button" tabindex="0" title="${report.name}">
            <div class="furat-recent-item__icon"><i class="fas ${iconClass}"></i></div>
            <div class="furat-recent-item__info">
                <div class="furat-recent-item__name">${report.name}</div>
                <div class="furat-recent-item__meta">${report.date || 'Sin fecha'}</div>
            </div>
        </div>`;
    }).join('');

    container.querySelectorAll('.furat-recent-item').forEach(item => {
        const handler = () => selectDocument(item.dataset.path);
        item.addEventListener('click', handler);
        item.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handler();
            }
        });
    });
}

function showDashboardError(message) {
    document.getElementById('yearBars').innerHTML = `
        <div class="furat-error-panel">
            <h3><i class="fas fa-exclamation-triangle"></i> Error al cargar datos</h3>
            <p>${message}</p>
            <p>Verifica que existan archivos FURAT en el módulo de Reportes.</p>
        </div>`;
}

// ═══════════════════════════════════════════════════════
// LIBRARY
// ═══════════════════════════════════════════════════════

async function loadLibrary() {
    console.log('[FURAT] Loading library');
    showLibraryLoading();

    try {
        const result = await callParentAPI('furat-get-library-data', getModuleParams());
        console.log('[FURAT] Library data loaded:', result);

        allFolders = result.folders || [];
        allFiles = result.files || [];
        filteredFiles = [...allFiles];

        // 📦660 — Cargar metadata de la DB para enriquecer cards/tabla con chips.
        // No bloquea el render principal si falla.
        try {
            var params = getModuleParams();
            var metaRes = await callParentAPI('furat-list-metadata', { companyName: params.companyName });
            libraryMetadata = {};
            if (metaRes && Array.isArray(metaRes.metadata)) {
                metaRes.metadata.forEach(function (m) {
                    if (m && m.file_path) {
                        // Normalizar el path para matchear con file.path
                        var key = m.file_path.replace(/\\/g, '/').toLowerCase();
                        libraryMetadata[key] = m;
                    }
                });
            }
        } catch (metaErr) {
            console.warn('[FURAT] No se pudo cargar metadata:', metaErr);
            libraryMetadata = {};
        }

        // Populate filter chips de año
        populateFilterChips(result.availableYears || []);

        // Render root level
        activeFolder = null;
        pathHistory = [];
        // 📦663 — Header card (breadcrumb + toolbar): oculto en la raíz
        toggleDocumentsHeaderCard();
        renderLibraryBreadcrumb();
        renderLibraryFolders();
        renderLibraryDocuments();
    } catch (error) {
        console.error('[FURAT] Error loading library:', error);
        showLibraryError(error.message);
    }
}

function showLibraryLoading() {
    var folderList = document.getElementById('folderList');
    var documentList = document.getElementById('documentList');
    if (folderList) folderList.innerHTML = KairSkeleton.list(5);
    if (documentList) {
        documentList.innerHTML = '<div class="furat-empty-state-library">' +
            '<i class="fas fa-spinner fa-spin furat-empty-state-library__icon" style="font-size:1.5rem;opacity:0.5;"></i>' +
            '<p style="margin-top:0.5rem;">Cargando reportes...</p></div>';
    }
}

function populateFilterChips(years) {
    var container = document.getElementById('filterChips');
    if (!container) return;
    var currentValue = filterYear;
    // Limpiar chips de año (mantener el "Todos los años")
    var todosChip = container.querySelector('[data-year=""]');
    container.innerHTML = '';
    if (todosChip) container.appendChild(todosChip);
    // Agregar un chip por cada año, ordenados desc
    years.slice().sort(function (a, b) { return b - a; }).forEach(function (year) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'furat-chip' + (String(year) === currentValue ? ' furat-chip--active' : '');
        btn.setAttribute('data-year', year);
        btn.textContent = year;
        container.appendChild(btn);
    });
    // Marcar el chip activo
    updateActiveFilterChip();
}

function updateActiveFilterChip() {
    var container = document.getElementById('filterChips');
    if (!container) return;
    container.querySelectorAll('.furat-chip').forEach(function (chip) {
        var isActive = (chip.getAttribute('data-year') || '') === (filterYear || '');
        chip.classList.toggle('furat-chip--active', isActive);
    });
}

function applyFiltersAndRender() {
    filteredFiles = allFiles.filter(file => {
        var matchesSearch = !searchQuery || file.name.toLowerCase().includes(searchQuery);
        var matchesYear = !filterYear || (file.year && file.year.toString() === filterYear);
        return matchesSearch && matchesYear;
    });
    renderLibraryDocuments();
    updateResultsCounter();
}

function updateResultsCounter() {
    var counter = document.getElementById('resultsCounter');
    if (!counter) return;
    var total = allFiles.length;
    var shown = filteredFiles.length;
    if (filterYear) {
        counter.textContent = shown + ' / ' + total + ' (' + filterYear + ')';
    } else if (searchQuery) {
        counter.textContent = shown + ' resultado' + (shown === 1 ? '' : 's');
    } else {
        counter.textContent = total + ' reporte' + (total === 1 ? '' : 's') + ' en total';
    }
}

function renderLibraryBreadcrumb() {
    // 📦667 — Solo hay UN breadcrumb (#breadcrumbInline, dentro del header card).
    // Se muestra solo cuando hay folder activa. En la raíz no se muestra nada
    // (el usuario ya ve el título "Carpetas por año" + folder cards).
    var breadcrumbInline = document.getElementById('breadcrumbInline');
    if (!breadcrumbInline) return;

    if (!activeFolder) {
        // Raíz: el card completo está oculto, no hay breadcrumb visible.
        breadcrumbInline.innerHTML = '';
        return;
    }

    // 📦692-fix — Breadcrumb JERÁRQUICO. ANTES solo mostraba el nombre de la
    // carpeta actual (ej: "Todos los Reportes > Enero"). Ahora muestra la
    // cadena completa de ancestros ("Todos los Reportes > 2019 > Enero"),
    // y cada nivel es clickeable para volver atrás. Esto es necesario
    // porque ahora la navegación soporta subcarpetas (Enero dentro de 2019).
    //
    // Estructura: [Home] > [Padre1] > [Padre2] > [Actual]
    // El último (Actual) NO es clickeable, los demás sí.

    // Construir la jerarquía buscando cada nivel en allFolders
    var ancestors = [];
    var lookupPath = activeFolder;
    while (lookupPath) {
        var found = allFolders.find(function (f) {
            return (f.path || '').replace(/\\/g, '/').toLowerCase() ===
                   lookupPath.replace(/\\/g, '/').toLowerCase();
        });
        if (!found) break;
        ancestors.unshift(found);
        lookupPath = found.parentPath;
    }

    var html = '<button class="furat-breadcrumb-v2__root" data-path="" type="button" title="Ir a la raíz">' +
        '<i class="fas fa-home" aria-hidden="true"></i>' +
        '<span>Todos los Reportes</span></button>';

    // Cada ancestro es un botón clickeable. El ÚLTIMO ancestro es la carpeta
    // actual (folder activo) → lo mostramos como texto no clickeable, no como botón.
    ancestors.forEach(function (folder, idx) {
        var name = folder.name || folder.path.split(/[\\/]/).pop();
        var isLast = (idx === ancestors.length - 1);
        html += '<i class="fas fa-chevron-right furat-breadcrumb-v2__sep" aria-hidden="true"></i>';
        if (isLast) {
            // Carpeta actual: solo texto, no botón
            html += '<span class="furat-breadcrumb-v2__current" title="' + escapeHtml(name) + '">' + escapeHtml(name) + '</span>';
        } else {
            // Ancestro: botón clickeable. Usamos __item (NO __crumb) para reusar
            // los estilos ya definidos en CSS junto con __root.
            html += '<button class="furat-breadcrumb-v2__item" data-path="' + escapeHtml(folder.path) + '" type="button" title="Ir a ' + escapeHtml(name) + '">' +
                    escapeHtml(name) + '</button>';
        }
    });

    breadcrumbInline.innerHTML = html;
}

function renderLibraryFolders() {
    var container = document.getElementById('foldersSection');
    var list = document.getElementById('folderList');
    var meta = document.getElementById('foldersMeta');
    if (!container || !list) return;

    var subfolders = activeFolder
        ? allFolders.filter(f => f.parentPath === activeFolder)
        : allFolders.filter(f => !f.parentPath || f.parentPath === '');

    if (subfolders.length === 0) {
        container.style.display = 'none';
        return;
    }

    container.style.display = 'block';
    if (meta) meta.textContent = subfolders.length + ' carpeta' + (subfolders.length === 1 ? '' : 's');

    list.innerHTML = subfolders.map(function (folder) {
        var yearMatch = (folder.name || '').match(/\d{4}/);
        var year = yearMatch ? yearMatch[0] : folder.name;
        // 📦1170 — Contar los archivos de esta carpeta Y de sus SUBCARPETAS: el
        // conteo de la card ya es recursivo (2018 -> 2018/Enero -> 2 reportes),
        // asi que el badge decia "Vacía" en una carpeta que tenia 2 reportes.
        var normCarpeta = function (p) { return (p || '').replace(/\\/g, '/').toLowerCase(); };
        var fpCarpeta = normCarpeta(folder.path);
        var filesInFolder = allFiles.filter(function (f) {
            var fpn = normCarpeta(f.folderPath);
            return fpn === fpCarpeta || fpn.indexOf(fpCarpeta + '/') === 0;
        });
        var totalInFolder = filesInFolder.length;
        var withMeta = filesInFolder.filter(function (f) {
            return !!libraryMetadata[(f.path || '').replace(/\\/g, '/').toLowerCase()];
        }).length;
        var activeClass = activeFolder === folder.path ? ' furat-folder-card-v2--active' : '';
        var badge = totalInFolder > 0
            ? (withMeta > 0
                ? '<span class="furat-folder-card-v2__badge furat-folder-card-v2__badge--with-meta" title="Reportes con metadata para análisis"><i class="fas fa-chart-pie"></i> ' + withMeta + ' con análisis</span>'
                : '<span class="furat-folder-card-v2__badge furat-folder-card-v2__badge--no-meta" title="Sin metadata todavía">Sin metadata</span>')
            : '<span class="furat-folder-card-v2__badge furat-folder-card-v2__badge--no-meta">Vacía</span>';

        return '<button class="furat-folder-card-v2' + activeClass + '" data-path="' + escapeHtml(folder.path) + '" data-name="' + escapeHtml(folder.name) + '" data-count="' + (folder.count || totalInFolder || 0) + '" type="button">' +
            '  <div class="furat-folder-card-v2__icon"><i class="fas fa-folder" aria-hidden="true"></i></div>' +
            '  <div class="furat-folder-card-v2__year">' + escapeHtml(year) + '</div>' +
            '  <div class="furat-folder-card-v2__name">' + escapeHtml(folder.name) + '</div>' +
            '  <div class="furat-folder-card-v2__count"><strong>' + (folder.count || totalInFolder || 0) + '</strong> reporte' + ((folder.count || totalInFolder || 0) === 1 ? '' : 's') + '</div>' +
            badge +
            '</button>';
    }).join('');
}

function renderLibraryDocuments() {
    var container = document.getElementById('documentList');
    var counter = document.getElementById('docsCount');
    if (!container) return;

    // Normalizar rutas para comparación
    var normalizePath = function (p) { return p ? p.replace(/\\/g, '/').toLowerCase() : null; };
    var activeFolderNormalized = normalizePath(activeFolder);

    var filesToShow = activeFolder
        ? filteredFiles.filter(function (f) { return normalizePath(f.folderPath) === activeFolderNormalized; })
        : filteredFiles;

    if (counter) counter.textContent = filesToShow.length + ' archivo' + (filesToShow.length === 1 ? '' : 's');

    // Empty states
    if (filesToShow.length === 0) {
        if (activeFolder) {
            container.innerHTML = '<div class="furat-empty-state-library">' +
                '<div class="furat-empty-state-library__icon"><i class="fas fa-folder-open" aria-hidden="true"></i></div>' +
                '<h3>No hay reportes en esta carpeta</h3>' +
                '<p>Arrastrá un PDF a la drop zone de arriba para subir el primer FURAT acá.</p>' +
                '</div>';
        } else {
            container.innerHTML = '<div class="furat-empty-state-library">' +
                '<div class="furat-empty-state-library__icon"><i class="fas fa-search" aria-hidden="true"></i></div>' +
                '<h3>No se encontraron reportes</h3>' +
                '<p>Probá cambiar el filtro de año o limpiar la búsqueda.</p>' +
                '</div>';
        }
        return;
    }

    // Tabla enterprise
    var rows = filesToShow.map(function (file) {
        var fileKey = (file.path || '').replace(/\\/g, '/').toLowerCase();
        var meta = libraryMetadata[fileKey] || null;
        var ext = (file.icon || 'pdf');
        var iconClass = ext === 'excel' ? 'fur-table__file-icon--excel'
                      : ext === 'word' ? 'fur-table__file-icon--word'
                      : ext === 'pdf' ? 'fur-table__file-icon--pdf'
                      : 'fur-table__file-icon--other';
        var iconTag = ext === 'excel' ? 'fa-file-excel'
                    : ext === 'word' ? 'fa-file-word'
                    : 'fa-file-pdf';
        var sizeStr = file.size || '';
        var modifiedStr = file.date || '—';
        // Mostrar fecha del accidente si hay metadata, sino la fecha de modificación
        var accidentDateStr = meta && meta.accident_date
            ? formatAccidentDate(meta.accident_date)
            : null;
        var dateCell = accidentDateStr
            ? '<span title="Fecha del accidente">' + escapeHtml(accidentDateStr) + '</span>'
            : '<span class="furat-table__date">' + escapeHtml(modifiedStr) + '</span>';
        // Tipo con icono
        var typeCell = meta && meta.accident_type
            ? '<span class="furat-table__type"><i class="fas ' + getTypeIcon(meta.accident_type) + '"></i> ' + escapeHtml(translateAccidentType(meta.accident_type)) + '</span>'
            : '<span class="furat-table__type" style="opacity:0.5;">—</span>';
        // Gravedad
        var severityCell = meta && meta.severity
            ? '<span class="furat-table__severity furat-table__severity--' + escapeHtml(meta.severity) + '">' + escapeHtml(translateSeverity(meta.severity)) + '</span>'
            : '<span class="furat-table__severity furat-table__severity--no-meta">Sin metadata</span>';
        // Área
        var areaCell = meta && meta.area
            ? '<span>' + escapeHtml(meta.area) + '</span>'
            : '<span style="opacity:0.5;">—</span>';

        return '<tr data-path="' + escapeHtml(file.path) + '">' +
            '<td><div class="furat-table__name">' +
                '<span class="furat-table__file-icon ' + iconClass + '"><i class="fas ' + iconTag + '"></i></span>' +
                '<span class="furat-table__name-text" title="' + escapeHtml(file.name) + '">' + escapeHtml(file.name) + '</span>' +
                '</div></td>' +
            '<td>' + typeCell + '</td>' +
            '<td>' + severityCell + '</td>' +
            '<td>' + areaCell + '</td>' +
            '<td>' + dateCell + '</td>' +
            '<td><div class="furat-table__actions">' +
                '<button class="furat-table__action-btn" data-action="view" title="Ver reporte"><i class="fas fa-eye"></i></button>' +
                '<button class="furat-table__action-btn" data-action="download" title="Descargar"><i class="fas fa-download"></i></button>' +
                '<button class="furat-table__action-btn" data-action="metadata" title="Editar metadata"><i class="fas fa-pen-to-square"></i></button>' +
                '</div></td>' +
            '</tr>';
    }).join('');

    container.innerHTML = '<table class="furat-table">' +
        '<thead><tr>' +
            '<th>Reporte</th>' +
            '<th>Tipo</th>' +
            '<th>Gravedad</th>' +
            '<th>Área</th>' +
            '<th>Fecha</th>' +
            '<th style="text-align:right;">Acciones</th>' +
            '</tr></thead>' +
        '<tbody>' + rows + '</tbody>' +
        '</table>';

    // Actualizar counter
    updateResultsCounter();
}

// Helpers de traducción
function translateAccidentType(type) {
    var TYPES = {
        caida: 'Caída', golpe: 'Golpe', atrapamiento: 'Atrapamiento',
        corte: 'Corte/Herida', quemadura: 'Quemadura', esfuerzo: 'Esfuerzo físico',
        exposicion: 'Exposición', otro: 'Otro'
    };
    return TYPES[type] || type;
}
function translateSeverity(sev) {
    var SEVS = { leve: 'Leve', moderado: 'Moderado', grave: 'Grave', mortal: 'Mortal' };
    return SEVS[sev] || sev;
}
function getTypeIcon(type) {
    var ICONS = {
        caida: 'fa-person-falling',
        golpe: 'fa-hand-fist',
        atrapamiento: 'fa-compress',
        corte: 'fa-scissors',
        quemadura: 'fa-fire',
        esfuerzo: 'fa-dumbbell',
        exposicion: 'fa-flask',
        otro: 'fa-circle-exclamation'
    };
    return ICONS[type] || 'fa-circle-exclamation';
}
function formatAccidentDate(iso) {
    if (!iso) return '';
    var parts = String(iso).split('-');
    if (parts.length !== 3) return iso;
    return parts[2] + '/' + parts[1] + '/' + parts[0];
}

async function selectFolder(path) {
    console.log(`[FURAT] Selecting folder: ${path}`);
    // Asegurarnos de estar en la vista de biblioteca
    if (currentView !== 'library') {
        switchView('library');
    }
    activeFolder = path;
    toggleDocumentsHeaderCard();
    renderLibraryBreadcrumb();
    renderLibraryFolders();
    renderLibraryDocuments();
}

async function navigateToPath(path) {
    console.log(`[FURAT] Navigating to path: ${path}`);
    activeFolder = path || null;
    toggleDocumentsHeaderCard();
    renderLibraryBreadcrumb();
    renderLibraryFolders();
    renderLibraryDocuments();
}

// 📦668 — Mostrar/ocultar el header card (breadcrumb + toolbar) según folder activa.
// En la raíz se oculta. En una carpeta se muestra.
// Además, oculta el toolbar de la biblioteca (con drop zone + título) en carpetas,
// porque en una carpeta no se ven las folder cards ni la drop zone superior.
function toggleDocumentsHeaderCard() {
    var card = document.getElementById('documentsHeaderCard');
    if (card) card.hidden = !activeFolder;

    var libraryToolbar = document.getElementById('libraryToolbar');
    if (libraryToolbar) libraryToolbar.hidden = !!activeFolder;
}

// ═══════════════════════════════════════════════════════
// DOCUMENT VIEWER — 📦686 — Migrado al kair-fv-modal (Bandeja Integrada)
// Mismo modal/estilos/lógica que el preview de adjuntos del correo.
// Soporta PDF, Office (xlsx/docx), imágenes, etc. con toolbar/zoom/search.
// ═══════════════════════════════════════════════════════

let _fvCurrentUrl = null;

async function selectDocument(filePath) {
    console.log(`[FURAT] Selecting document: ${filePath}`);
    currentDocument = { path: filePath };
    await openFuratPreview(filePath);
}

// ─── File viewer helpers (mismo patrón que Bandeja Integrada) ───
function _fvFormatBytes(n) {
    if (!n || n < 0) return '0 B';
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1024 / 1024).toFixed(2) + ' MB';
}

function _fvShowError(msg) {
    const body = document.getElementById('fv-body');
    if (!body) return;
    body.querySelectorAll('.kair-fv-loading,.kair-fv-error').forEach(function (el) { el.remove(); });
    const div = document.createElement('div');
    div.className = 'kair-fv-error';
    div.innerHTML = '<p>' + msg + '</p>';
    body.appendChild(div);
}

function _fvShowLoading(text) {
    const body = document.getElementById('fv-body');
    if (!body) return;
    body.querySelectorAll('.kair-fv-loading,.kair-fv-error').forEach(function (el) { el.remove(); });
    const div = document.createElement('div');
    div.className = 'kair-fv-loading';
    div.id = 'fv-loading';
    div.innerHTML = '<div class="kair-fv-spinner"></div><p>' + (text || 'Cargando…') + '</p>';
    body.appendChild(div);
}

function closeFuratPreview() {
    const overlay = document.getElementById('fv-overlay');
    if (overlay) overlay.setAttribute('hidden', '');
    const body = document.getElementById('fv-body');
    if (body) {
        body.querySelectorAll('flyfish-file-viewer').forEach(function (el) {
            try { if (typeof el.unload === 'function') el.unload(); } catch (_) {}
            el.remove();
        });
        body.querySelectorAll('.kair-fv-loading,.kair-fv-error').forEach(function (el) { el.remove(); });
    }
    if (_fvCurrentUrl) {
        try { URL.revokeObjectURL(_fvCurrentUrl); } catch (_) {}
        _fvCurrentUrl = null;
    }
}

// ─── Apertura del preview: usa los mismos IPC handlers que ya existían
//      (get-pdf-preview / get-excel-preview / get-word-preview) y monta
//      el file-viewer vía window.kairFV.mountInContainer (mismo flujo
//      que la Bandeja Integrada). ───
async function openFuratPreview(filePath) {
    const overlay = document.getElementById('fv-overlay');
    const body    = document.getElementById('fv-body');
    if (!overlay || !body) {
        showNotification('Modal de preview no disponible', 'error');
        return;
    }

    const fileName  = filePath.replace(/\\/g, '/').split('/').pop();
    const extension = (fileName.split('.').pop() || '').toLowerCase();

    // Mostrar modal con metadata
    overlay.removeAttribute('hidden');
    const titleEl = document.getElementById('fv-filename');
    const sizeEl  = document.getElementById('fv-filesize');
    const badge   = document.getElementById('fv-ext-badge');
    if (titleEl) titleEl.textContent = fileName;
    if (badge)   { badge.textContent = extension.toUpperCase() || '…'; badge.setAttribute('data-ext', extension); }
    if (sizeEl)  sizeEl.textContent  = '…';

    _fvShowLoading('Cargando ' + fileName + '…');

    // Limpiar viewer previo
    body.querySelectorAll('flyfish-file-viewer').forEach(function (el) { el.remove(); });
    if (_fvCurrentUrl) { try { URL.revokeObjectURL(_fvCurrentUrl); } catch (_) {} _fvCurrentUrl = null; }

    try {
        // Determinar handler según extensión
        let result;
        if (extension === 'pdf') {
            result = await callParentAPI('get-pdf-preview', { filePath });
        } else if (['xls', 'xlsx'].includes(extension)) {
            result = await callParentAPI('get-excel-preview', { filePath });
        } else if (['doc', 'docx'].includes(extension)) {
            result = await callParentAPI('get-word-preview', { filePath });
        } else {
            // Otros formatos: intentar lectura directa de bytes
            result = await callParentAPI('read-file-bytes', { filePath });
        }

        if (!result || !result.success) {
            throw new Error((result && result.error) || 'Error al cargar el documento');
        }

        // Normalizar a { bytes, name, ext, size, mimeType }
        let bytes, mimeType, size;
        if (result.data && result.data.bytes) {
            // Modo file-viewer: ya viene con bytes crudos
            if (result.data.bytes instanceof Uint8Array) {
                bytes = result.data.bytes;
            } else if (Array.isArray(result.data.bytes)) {
                bytes = new Uint8Array(result.data.bytes);
            } else {
                bytes = new Uint8Array(result.data.bytes);
            }
            mimeType = result.data.mimeType || _guessMimeType(extension);
            size = result.data.size || bytes.byteLength;
        } else if (typeof result.data === 'string') {
            // Modo legacy: base64
            const binary = atob(result.data);
            bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
            mimeType = 'application/pdf';
            size = bytes.byteLength;
        } else {
            throw new Error('Formato de respuesta no soportado');
        }

        if (sizeEl) sizeEl.textContent = _fvFormatBytes(size);

        // Quitar loading
        body.querySelectorAll('.kair-fv-loading,.kair-fv-error').forEach(function (el) { el.remove(); });

        // Montar el file-viewer con el mismo patrón de Bandeja Integrada
        if (window.kairFV && typeof window.kairFV.mountInContainer === 'function') {
            const mountData = {
                bytes: bytes,
                name: fileName,
                ext: extension,
                size: size,
                mimeType: mimeType
            };
            const mount = window.kairFV.mountInContainer(body, mountData);
            if (mount && mount.url) _fvCurrentUrl = mount.url;
            console.log('[FURAT] File-viewer montado:', fileName, '(' + _fvFormatBytes(size) + ', .' + extension + ')');
        } else {
            // Fallback: iframe con blob URL
            const blob = new Blob([bytes], { type: mimeType });
            const blobUrl = URL.createObjectURL(blob);
            _fvCurrentUrl = blobUrl;
            const iframe = document.createElement('iframe');
            iframe.src = blobUrl;
            iframe.style.cssText = 'width:100%;height:100%;border:none;';
            body.appendChild(iframe);
            console.warn('[FURAT] kairFV no disponible — fallback iframe');
        }
    } catch (error) {
        console.error('[FURAT] Error loading document:', error);
        showFuratPreviewError(body, error.message, filePath);
    }
}

function _guessMimeType(ext) {
    const map = {
        pdf: 'application/pdf',
        xls: 'application/vnd.ms-excel',
        xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        doc: 'application/msword',
        docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        png: 'image/png',
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
        gif: 'image/gif',
        txt: 'text/plain'
    };
    return map[ext] || 'application/octet-stream';
}

function showFuratPreviewError(body, message, filePath) {
    const isPywin32    = /pywin32|win32com|pip install/i.test(message);
    const isUnsupported = /no soportado|no preview|preview.*no.*disponible/i.test(message);

    let iconHtml = '<i class="fas fa-exclamation-triangle" style="color:#b91c1c;font-size:2.5rem;"></i>';
    let title    = 'Error al cargar el documento';
    let detail   = '<p>' + message + '</p>';
    let extraBtn = '';

    if (isPywin32) {
        iconHtml = '<i class="fas fa-tools" style="color:#d97706;font-size:2.5rem;"></i>';
        title = 'Previsualización no disponible';
        detail = `
            <p>La conversión de archivos <strong>.doc/.docx</strong> requiere
            la librería <strong>pywin32</strong> de Python.</p>
            <code style="background:#f3f4f6;border:1px solid #e5e7eb;border-radius:6px;padding:8px 16px;font-family:monospace;font-size:.85rem;display:inline-block;margin:8px 0;">pip install pywin32</code>
            <p style="font-size:.8rem;color:#6b7280;">
                Ejecuta ese comando en la terminal con Python 3.13 y reinicia la aplicación.
            </p>`;
        extraBtn = '<button class="kair-fv-btn" id="modalOpenExtBtn" style="margin-top:10px;"><i class="fas fa-external-link-alt"></i> Abrir con aplicación externa</button>';
    } else if (isUnsupported) {
        iconHtml = '<i class="fas fa-file" style="color:#6b7280;font-size:2.5rem;"></i>';
        title = 'Formato no soportado';
        detail = '<p>Este tipo de archivo no puede previsualizarse. Puedes abrirlo con una aplicación externa.</p>';
        extraBtn = '<button class="kair-fv-btn" id="modalOpenExtBtn" style="margin-top:10px;"><i class="fas fa-external-link-alt"></i> Abrir externamente</button>';
    }

    body.innerHTML = `
        <div style="text-align:center;padding:2.5rem 2rem;">
            <div style="margin-bottom:1rem;">${iconHtml}</div>
            <h3 style="margin:0 0 .5rem;font-size:1.1rem;color:#1f2937;">${title}</h3>
            ${detail}
            ${extraBtn}
        </div>`;

    if (extraBtn && filePath) {
        const btn = document.getElementById('modalOpenExtBtn');
        if (btn) {
            btn.addEventListener('click', async () => {
                try {
                    await callParentAPI('open-path', filePath);
                    showNotification('Abriendo archivo con aplicación externa...', 'success');
                } catch (e) {
                    showNotification('No se pudo abrir el archivo externamente', 'error');
                }
            });
        }
    }
}

async function downloadCurrentDocument() {
    if (!currentDocument) {
        showNotification('No hay documento seleccionado', 'warning');
        return;
    }
    await downloadDocumentByPath(currentDocument.path);
}

async function downloadDocumentByPath(filePath) {
    try {
        showNotification('Preparando descarga...');
        const result = await callParentAPI('download-document', filePath);

        if (result.success) {
            const binaryData = atob(result.base64Data);
            const bytes = new Uint8Array(binaryData.length);
            for (let i = 0; i < binaryData.length; i++) {
                bytes[i] = binaryData.charCodeAt(i);
            }

            const blob = new Blob([bytes], { type: 'application/octet-stream' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = result.fileName || filePath.split('/').pop();
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);

            showNotification('Documento descargado exitosamente.', 'success');
        } else {
            showNotification(`Error en la descarga: ${result.error}`, 'error');
        }
    } catch (error) {
        showNotification(`Error en la descarga: ${error.message}`, 'error');
    }
}

async function downloadDocumentFromCard(filePath) {
    await downloadDocumentByPath(filePath);
}

async function printCurrentDocument() {
    if (!currentDocument) {
        showNotification('No hay documento seleccionado', 'warning');
        return;
    }

    const iframe = document.querySelector('#viewerContainer iframe');
    if (iframe && iframe.contentWindow) {
        try {
            iframe.contentWindow.print();
        } catch (e) {
            showNotification('No se puede imprimir directamente. Use la descarga e imprima desde el archivo.', 'warning');
        }
    }
}

// ═══════════════════════════════════════════════════════
// NOTIFICACIONES
// ═══════════════════════════════════════════════════════

// 📦676 — MIGRACIÓN a KAIRToast (sistema moderno unificado de toda la app).
// Antes: showNotification usaba un toast custom con CSS propio (.furat-notification).
// Ahora: wrapper que delega en window.KAIRToast.show() (assets/js/kair-toast.js).
// Mismo patrón que evaluacion-inicial-sg-sst.js y los demás módulos.
// Fallback defensivo: si KAIRToast no está disponible (ej: orden de carga raro),
// se usa console.error para no perder el mensaje silenciosamente.
function showNotification(message, type = 'info', opts) {
    if (typeof window.KAIRToast === 'object' && typeof window.KAIRToast.show === 'function') {
        // KAIRToast acepta 'success' | 'error' | 'warning' | 'info' | 'danger'
        window.KAIRToast.show(message, type, opts);
        return;
    }
    // Fallback
    console.warn('[FURAT][showNotification fallback] ' + type + ': ' + message);
}

// getNotificationIcon ya no se necesita (KAIRToast maneja los íconos).

// ═══════════════════════════════════════════════════════
// HELPERS DE CARGA
// ═══════════════════════════════════════════════════════

function showDashboardLoading() { /* already defined above */ }
function showLibraryLoading() { /* already defined above */ }
function showLibraryError(message) {
    document.getElementById('documentList').innerHTML = `
        <div class="furat-error-panel">
            <h3>Error al cargar la biblioteca</h3>
            <p>${message}</p>
        </div>`;
}

// ═══════════════════════════════════════════════════════
// 📦658 — UPLOAD DE FURAT (drag & drop + modal con metadata)
// ═══════════════════════════════════════════════════════

const ALLOWED_UPLOAD_EXT = ['.pdf', '.xls', '.xlsx', '.doc', '.docx'];
const ALLOWED_UPLOAD_MIMES = [
    'application/pdf',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
];
const MAX_UPLOAD_SIZE = 25 * 1024 * 1024; // 25 MB

function formatBytes(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / 1024 / 1024).toFixed(1) + ' MB';
}

function setupDropZone() {
    var dropZone = document.getElementById('dropZone');
    var dropzoneLink = document.getElementById('dropzoneLink');
    if (!dropZone) return;

    // Click en la dropzone (o el link) → abrir file picker
    function openFilePicker(e) {
        if (e) e.stopPropagation();
        var input = document.createElement('input');
        input.type = 'file';
        input.accept = '.pdf,.xls,.xlsx,.doc,.docx';
        input.style.display = 'none';
        document.body.appendChild(input);
        input.addEventListener('change', function () {
            if (input.files && input.files[0]) handleFileSelected(input.files[0]);
            input.remove();
        });
        input.click();
    }
    dropZone.addEventListener('click', openFilePicker);
    if (dropzoneLink) dropzoneLink.addEventListener('click', openFilePicker);

    // Drag & drop
    var dragCounter = 0; // Para detectar dragenter/leave en hijos
    function isFileDrag(e) {
        return e.dataTransfer && e.dataTransfer.types &&
               Array.from(e.dataTransfer.types).indexOf('Files') !== -1;
    }
    dropZone.addEventListener('dragenter', function (e) {
        if (!isFileDrag(e)) return;
        e.preventDefault();
        dragCounter++;
        dropZone.classList.add('furat-dropzone--dragover');
    });
    dropZone.addEventListener('dragover', function (e) {
        if (!isFileDrag(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
    });
    dropZone.addEventListener('dragleave', function (e) {
        if (!isFileDrag(e)) return;
        dragCounter = Math.max(0, dragCounter - 1);
        if (dragCounter === 0) dropZone.classList.remove('furat-dropzone--dragover');
    });
    dropZone.addEventListener('drop', function (e) {
        e.preventDefault();
        dragCounter = 0;
        dropZone.classList.remove('furat-dropzone--dragover');
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            handleFileSelected(e.dataTransfer.files[0]);
        }
    });

    // Keyboard: Enter o Space → abrir file picker
    dropZone.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openFilePicker();
        }
    });
}

// 📦670 — Drop zone aparece SOLO cuando se arrastra un archivo sobre una folder card.
// Al hacer dragenter/dragover sobre una card, la dropzone se posiciona encima de esa card
// con fondo opaco (azul claro) para tapar la card destino y confirmar visualmente
// a qué carpeta va el FURAT. Al salir (dragleave) o soltar (drop), se oculta.
function setupCardDropzone() {
    var dropZone = document.getElementById('dropZone');
    var foldersGrid = document.getElementById('folderList');
    if (!dropZone || !foldersGrid) return;

    var currentCard = null;
    var dragCounter = 0;
    var titleEl = dropZone.querySelector('.furat-dropzone__title');
    var subtitleEl = dropZone.querySelector('.furat-dropzone__subtitle');
    var defaultTitle = titleEl ? titleEl.textContent : '';
    var defaultSubtitle = subtitleEl ? subtitleEl.textContent : '';

    function isFileDrag(e) {
        return e.dataTransfer && e.dataTransfer.types &&
               Array.from(e.dataTransfer.types).indexOf('Files') !== -1;
    }

    function showOnCard(card) {
        if (!card) return;
        // 📦681 — FIX: usar getBoundingClientRect() y restar el rect del offsetParent
        // REAL de la dropzone (no del grid). Antes usaba card.offsetTop relativo
        // al GRID, pero la dropzone es sibling del grid (hija de .furat-card__body),
        // así que su offsetParent es .furat-card__body. Con la resta cardOffset - bodyOffset
        // obtenemos la posición correcta que se interpreta relativo a su offsetParent.
        var cardRect = card.getBoundingClientRect();
        var dropzoneParent = dropZone.offsetParent || document.body;
        var parentRect = dropzoneParent.getBoundingClientRect();
        var top = Math.round(cardRect.top - parentRect.top);
        var left = Math.round(cardRect.left - parentRect.left);
        var width = Math.round(cardRect.width);
        var height = Math.round(cardRect.height);
        var yearEl = card.querySelector('.furat-folder-card-v2__year');
        var year = yearEl ? yearEl.textContent.trim() : '?';
        dropZone.style.top = top + 'px';
        dropZone.style.left = left + 'px';
        dropZone.style.width = width + 'px';
        dropZone.style.height = height + 'px';
        // Loggear solo cuando cambia la card destino (no en cada dragover)
        if (card !== currentCard) {
            var idx = Array.prototype.indexOf.call(foldersGrid.children, card);
            console.log(
                '[FURAT][dropzone] CAMBIO card=' + year +
                ' (idx=' + idx + ')' +
                ' | card rect.top=' + Math.round(cardRect.top) + ' rect.left=' + Math.round(cardRect.left) +
                ' rect.width=' + Math.round(cardRect.width) + ' rect.height=' + Math.round(cardRect.height) +
                ' | dropzone top=' + top + ' left=' + left + ' w=' + width + ' h=' + height +
                ' | parentOffsetTop=' + Math.round(parentRect.top) + ' parentOffsetLeft=' + Math.round(parentRect.left) +
                ' | dropzoneOffsetParent=' + (dropzoneParent.tagName + (dropzoneParent.id ? '#' + dropzoneParent.id : ''))
            );
        }
        if (titleEl) titleEl.textContent = year ? ('Soltá en ' + year) : 'Soltá acá';
        if (subtitleEl) subtitleEl.textContent = '';
        currentCard = card;
        dropZone.classList.add('furat-dropzone--visible');
    }

    function hide() {
        dropZone.classList.remove('furat-dropzone--visible');
        currentCard = null;
        if (titleEl) titleEl.textContent = defaultTitle;
        if (subtitleEl) subtitleEl.textContent = defaultSubtitle;
    }

    foldersGrid.addEventListener('dragenter', function (e) {
        if (!isFileDrag(e)) return;
        e.preventDefault();
        dragCounter++;
        var card = e.target.closest('.furat-folder-card-v2');
        if (dragCounter === 1) console.log('[FURAT][dropzone] dragenter (counter=' + dragCounter + ')');
        if (card) showOnCard(card);
        else console.log('[FURAT][dropzone] dragenter: target=' + (e.target.tagName + (e.target.className ? '.' + e.target.className.split(' ').join('.') : '')) + ' (NO card detectada)');
    });

    foldersGrid.addEventListener('dragover', function (e) {
        if (!isFileDrag(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        // SIEMPRE actualizar la posición (sin condición de card diferente) para
        // garantizar alineación perfecta en cada frame, sin desfases.
        var card = e.target.closest('.furat-folder-card-v2');
        if (card) showOnCard(card);
    });

    foldersGrid.addEventListener('dragleave', function (e) {
        if (!isFileDrag(e)) return;
        dragCounter = Math.max(0, dragCounter - 1);
        if (dragCounter === 0) {
            console.log('[FURAT][dropzone] dragleave (counter=0) → hide');
            hide();
        }
    });

    foldersGrid.addEventListener('drop', function (e) {
        if (!isFileDrag(e)) return;
        e.preventDefault();
        dragCounter = 0;
        console.log('[FURAT][dropzone] drop en card=' + (currentCard ? currentCard.querySelector('.furat-folder-card-v2__year').textContent : '?'));
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            handleFileSelected(e.dataTransfer.files[0]);
        }
        hide();
    });
}

function setupUploadModal() {
    var modal = document.getElementById('uploadModal');
    var overlay = document.getElementById('uploadModalOverlay');
    var closeBtn = document.getElementById('uploadModalClose');
    var cancelBtn = document.getElementById('uploadModalCancel');
    var submitBtn = document.getElementById('uploadModalSubmit');
    var removeFileBtn = document.getElementById('uploadFileRemove');
    var form = document.getElementById('uploadForm');
    if (!modal) return;

    function closeModal() {
        modal.classList.add('hidden');
        uploadState.modalOpen = false;
        // Reset form
        if (form) form.reset();
        resetUploadState();
    }

    if (overlay) overlay.addEventListener('click', closeModal);
    if (closeBtn) closeBtn.addEventListener('click', closeModal);
    if (cancelBtn) cancelBtn.addEventListener('click', closeModal);
    if (removeFileBtn) removeFileBtn.addEventListener('click', resetUploadState);

    // Escape cierra el modal
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && uploadState.modalOpen) closeModal();
    });

    // Validación reactiva: habilitar submit solo si archivo + form OK
    if (form) {
        form.addEventListener('input', updateSubmitButtonState);
        form.addEventListener('change', updateSubmitButtonState);
    }
    if (submitBtn) submitBtn.addEventListener('click', submitUpload);
}

function resetUploadState() {
    uploadState.file = null;
    uploadState.fileBase64 = null;
    uploadState.fileExt = '';
    uploadState.fileType = '';
    uploadState.fileSize = 0;
    var preview = document.getElementById('uploadFilePreview');
    if (preview) preview.hidden = true;
    updateSubmitButtonState();
}

function handleFileSelected(file) {
    // Validar tipo
    var ext = '.' + (file.name.split('.').pop() || '').toLowerCase();
    var typeOk = ALLOWED_UPLOAD_EXT.indexOf(ext) !== -1 ||
                 (file.type && ALLOWED_UPLOAD_MIMES.indexOf(file.type) !== -1);
    if (!typeOk) {
        showNotification('Tipo de archivo no permitido. Solo se aceptan PDF, Excel y Word.', 'error');
        return;
    }
    // Validar tamaño
    if (file.size > MAX_UPLOAD_SIZE) {
        showNotification('El archivo excede el tamaño máximo permitido (25 MB).', 'error');
        return;
    }

    // Leer como base64
    var reader = new FileReader();
    reader.onload = function (e) {
        var dataUrl = e.target.result;
        // dataUrl es algo como "data:application/pdf;base64,JVBERi0xLjQKJ..."
        var base64 = dataUrl.split(',')[1] || dataUrl;
        uploadState.file = file;
        uploadState.fileBase64 = base64;
        uploadState.fileExt = ext;
        uploadState.fileType = file.type || '';
        uploadState.fileSize = file.size;
        renderUploadFilePreview();
        // Si el modal no está abierto, abrirlo
        if (!uploadState.modalOpen) openUploadModal();
    };
    reader.onerror = function () {
        showNotification('No se pudo leer el archivo', 'error');
    };
    reader.readAsDataURL(file);
}

function renderUploadFilePreview() {
    var preview = document.getElementById('uploadFilePreview');
    var nameEl = document.getElementById('uploadFileName');
    var metaEl = document.getElementById('uploadFileMeta');
    var iconEl = document.getElementById('uploadFileIcon');
    if (!preview || !nameEl || !metaEl) return;

    nameEl.textContent = uploadState.file ? uploadState.file.name : '';
    metaEl.textContent = formatBytes(uploadState.fileSize);

    // Color del icono según tipo
    if (iconEl) {
        iconEl.className = 'furat-modal__file-icon';
        if (uploadState.fileExt === '.pdf') iconEl.classList.add('furat-modal__file-icon--pdf');
        else if (uploadState.fileExt === '.xls' || uploadState.fileExt === '.xlsx') iconEl.classList.add('furat-modal__file-icon--excel');
        else if (uploadState.fileExt === '.doc' || uploadState.fileExt === '.docx') iconEl.classList.add('furat-modal__file-icon--word');
        var icon = iconEl.querySelector('i');
        if (icon) {
            icon.className = uploadState.fileExt === '.pdf' ? 'fas fa-file-pdf'
                          : (uploadState.fileExt === '.xls' || uploadState.fileExt === '.xlsx') ? 'fas fa-file-excel'
                          : (uploadState.fileExt === '.doc' || uploadState.fileExt === '.docx') ? 'fas fa-file-word'
                          : 'fas fa-file';
        }
    }
    preview.hidden = false;
    updateSubmitButtonState();
}

// ═══════════════════════════════════════════════════════
// 📦680 — MODAL "CREAR NUEVA CARPETA" (período)
// ═══════════════════════════════════════════════════════

// 📦692 — Context menu de carpetas (click derecho)
// Patrón similar a 1.1.1 responsable-sg: context menu con show/hide via class
// + position absolute via style.left/top + click outside para cerrar.
var folderContextMenuTarget = null; // { name, path, count }

function showFolderContextMenu(x, y, folder) {
    var menu = document.getElementById('folderContextMenu');
    if (!menu) return;
    folderContextMenuTarget = folder;
    var nameEl = document.getElementById('folderContextMenuName');
    if (nameEl) nameEl.textContent = folder.name;
    menu.classList.add('is-visible');
    menu.style.left = x + 'px';
    menu.style.top = y + 'px';
    // Ajuste si se sale de pantalla
    setTimeout(function () {
        var rect = menu.getBoundingClientRect();
        if (rect.right > window.innerWidth) {
            menu.style.left = (window.innerWidth - rect.width - 10) + 'px';
        }
        if (rect.bottom > window.innerHeight) {
            menu.style.top = (window.innerHeight - rect.height - 10) + 'px';
        }
    }, 0);
}

function hideFolderContextMenu() {
    var menu = document.getElementById('folderContextMenu');
    if (menu) menu.classList.remove('is-visible');
    folderContextMenuTarget = null;
}

function setupFolderContextMenuHandlers() {
    var addBtn = document.getElementById('folderContextMenuAdd');
    var openBtn = document.getElementById('folderContextMenuOpen');
    var deleteBtn = document.getElementById('folderContextMenuDelete');

    if (addBtn) {
        addBtn.addEventListener('click', function () {
            var target = folderContextMenuTarget;
            hideFolderContextMenu();
            if (!target) return;
            // Setear activeFolder al target (sin disparar loadLibrary) y abrir modal
            activeFolder = target.path;
            // Re-renderizar el breadcrumb para que muestre el contexto
            renderLibraryBreadcrumb();
            renderLibraryFolders();
            renderLibraryDocuments();
            openCreateFolderModal();
        });
    }
    if (openBtn) {
        openBtn.addEventListener('click', function () {
            var target = folderContextMenuTarget;
            hideFolderContextMenu();
            if (!target) return;
            // Abrir carpeta con la app predeterminada (explorador de Windows)
            callParentAPI('open-path', { path: target.path }).catch(function (err) {
                console.warn('[FURAT] open-path error:', err);
            });
        });
    }
    if (deleteBtn) {
        deleteBtn.addEventListener('click', function () {
            var target = folderContextMenuTarget;
            hideFolderContextMenu();
            if (!target) return;
            openDeleteFolderModal(target);
        });
    }
}

// 📦692 — Modal de confirmación para eliminar carpeta
function setupDeleteFolderModal() {
    var closeBtn = document.getElementById('deleteFolderModalClose');
    var cancelBtn = document.getElementById('deleteFolderModalCancel');
    var submitBtn = document.getElementById('deleteFolderModalSubmit');
    var overlay = document.getElementById('deleteFolderModalOverlay');
    if (closeBtn) closeBtn.addEventListener('click', closeDeleteFolderModal);
    if (cancelBtn) cancelBtn.addEventListener('click', closeDeleteFolderModal);
    if (overlay) overlay.addEventListener('click', closeDeleteFolderModal);
    if (submitBtn) submitBtn.addEventListener('click', submitDeleteFolder);
}

var deleteFolderTarget = null; // { name, path }

function openDeleteFolderModal(folder) {
    var modal = document.getElementById('deleteFolderModal');
    var nameEl = document.getElementById('deleteFolderName');
    var countEl = document.getElementById('deleteFolderFileCount');
    if (!modal) return;
    deleteFolderTarget = folder;
    if (nameEl) nameEl.textContent = folder.name;
    if (countEl) countEl.textContent = folder.count || 0;
    modal.classList.remove('hidden');
}

function closeDeleteFolderModal() {
    var modal = document.getElementById('deleteFolderModal');
    if (modal) modal.classList.add('hidden');
    deleteFolderTarget = null;
}

async function submitDeleteFolder() {
    var submitBtn = document.getElementById('deleteFolderModalSubmit');
    var target = deleteFolderTarget;
    if (!target) return;
    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Eliminando...';
    }
    try {
        // 📦692 — getModuleParams() lee company/module/submodule de la URL del iframe.
        // Es la forma estándar de obtener la empresa activa (la que el parent
        // renderer pasa al iframe cuando lo crea).
        var params = getModuleParams();
        var result = await callParentAPI('furat-delete-folder', {
            folderPath: target.path,
            companyName: params.companyName
        });
        if (result && result.success) {
            var metaCount = result.deletedMetadataRecords || 0;
            showNotification(
                'Carpeta "' + target.name + '" eliminada' +
                (metaCount > 0 ? ' (incluye ' + metaCount + ' registro(s) de metadata)' : ''),
                'success'
            );
            closeDeleteFolderModal();
            // Si la carpeta eliminada era la carpeta activa, navegar a la raíz
            if (activeFolder === target.path) {
                navigateToPath(null);
            }
            // Refrescar la biblioteca
            loadLibrary();
        } else {
            var msg = (result && result.error && result.error.message) || 'Error desconocido';
            showNotification('Error al eliminar: ' + msg, 'error');
        }
    } catch (e) {
        showNotification('Error al eliminar: ' + (e.message || 'desconocido'), 'error');
    } finally {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = '<i class="fas fa-trash-alt"></i><span> Eliminar definitivamente</span>';
        }
    }
}

// Helper: obtener el nombre de la empresa activa desde el iframe.
// (Ya no se usa, lo dejamos por compatibilidad. Usar getModuleParams().companyName)
function getActiveCompanyName() {
    if (typeof window !== 'undefined' && window.KairData && window.KairData.activeCompany) {
        return window.KairData.activeCompany;
    }
    var companyEl = document.querySelector('[data-company-name]');
    if (companyEl) return companyEl.getAttribute('data-company-name');
    if (typeof state !== 'undefined' && state.company) return state.company;
    return null;
}

// 📦693 — Modal de edición de metadata
var editMetadataTarget = null; // { name, path }

function setupEditMetadataModal() {
    var closeBtn = document.getElementById('editMetadataModalClose');
    var cancelBtn = document.getElementById('editMetadataModalCancel');
    var submitBtn = document.getElementById('editMetadataModalSubmit');
    var overlay = document.getElementById('editMetadataModalOverlay');
    if (closeBtn) closeBtn.addEventListener('click', furatCancelarExtraccion);
    if (cancelBtn) cancelBtn.addEventListener('click', furatCancelarExtraccion);
    if (overlay) overlay.addEventListener('click', furatCancelarExtraccion);
    if (submitBtn) submitBtn.addEventListener('click', function () { submitEditMetadata(false); });
    // 📦1170 — "Guardar y siguiente": guarda este y abre el siguiente pendiente
    var saveNextBtn = document.getElementById('editMetadataModalSaveNext');
    if (saveNextBtn) saveNextBtn.addEventListener('click', function () { submitEditMetadata(true); });
}

async function openEditMetadataModal(file) {
    var modal = document.getElementById('editMetadataModal');
    var nameEl = document.getElementById('editMetadataFileName');
    if (!modal) return;
    editMetadataTarget = file;
    if (nameEl) nameEl.textContent = file.name;

    // Limpiar campos antes de cargar
    document.getElementById('editMetadataAccidentDate').value = '';
    document.getElementById('editMetadataSeverity').value = '';
    document.getElementById('editMetadataAccidentType').value = '';
    document.getElementById('editMetadataArea').value = '';
    document.getElementById('editMetadataReportedBy').value = '';
    document.getElementById('editMetadataDescription').value = '';

    modal.classList.remove('hidden');
    actualizarBotonGuardarSiguiente();
    furatPistaDeOrigen('');

    // 1) La metadata YA GUARDADA manda: es la que el owner aprobó.
    var hayGuardada = false;
    try {
        var result = await callParentAPI('furat-get-metadata-for-file', file.path);
        if (result && result.metadata) {
            hayGuardada = aplicarMetadataAlForm(result.metadata);
        }
    } catch (e) {
        console.warn('[FURAT] No se pudo cargar metadata existente:', e.message);
    }
    if (hayGuardada) {
        furatPistaDeOrigen('Metadata guardada — editá lo que necesites.');
        return;
    }

    // 2) 📦1170 — Si NO hay metadata guardada, el EXTRACTOR lee el PDF y deja el
    // formulario prellenado. El owner igual revisa y guarda: nada se guarda solo.
    try {
        var ext = await callParentAPI('furat-extract-metadata', { filePath: file.path });
        if (ext && ext.success && ext.metadata) {
            if (aplicarMetadataAlForm(ext.metadata)) {
                furatPistaDeOrigen('Datos leídos del PDF — revisalos y guardá.');
                return;
            }
        }
        furatPistaDeOrigen('Este PDF no trae estos datos: completá a mano.');
    } catch (e2) {
        console.warn('[FURAT] No se pudo leer el PDF:', e2.message);
        furatPistaDeOrigen('No se pudo leer el PDF: completá a mano.');
    }
}

function closeEditMetadataModal() {
    var modal = document.getElementById('editMetadataModal');
    if (modal) modal.classList.add('hidden');
    editMetadataTarget = null;
}

async function submitEditMetadata(guardarYSeguir) {
    var submitBtn = document.getElementById('editMetadataModalSubmit');
    var target = editMetadataTarget;
    if (!target) return;
    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Guardando...';
    }
    try {
        var params = getModuleParams();
        var payload = {
            filePath: target.path,
            companyName: params.companyName,
            accidentDate: document.getElementById('editMetadataAccidentDate').value || null,
            accidentType: document.getElementById('editMetadataAccidentType').value || null,
            severity: document.getElementById('editMetadataSeverity').value || null,
            area: document.getElementById('editMetadataArea').value || null,
            reportedBy: document.getElementById('editMetadataReportedBy').value || null,
            description: document.getElementById('editMetadataDescription').value || null
        };
        var result = await callParentAPI('furat-upsert-metadata', payload);
        if (result && result.success) {
            showNotification('Metadata guardada para "' + target.name + '"', 'success');
            closeEditMetadataModal();
            // Refrescar la tabla de documentos + el dashboard
            loadLibrary();
            if (typeof loadDashboard === 'function') loadDashboard();
            // 📦1170 — "Guardar y siguiente": el siguiente pendiente de la cola.
            if (guardarYSeguir) {
                var siguiente = (furatColaExtraccion || []).shift();
                if (siguiente) {
                    openEditMetadataModal(siguiente);
                } else {
                    showNotification('Listo — no quedan FURAT sin metadata', 'success');
                }
            }
        } else {
            var msg = (result && result.error && result.error.message) || 'Error desconocido';
            showNotification('Error: ' + msg, 'error');
        }
    } catch (e) {
        showNotification('Error: ' + (e.message || 'desconocido'), 'error');
    } finally {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = '<i class="fas fa-save"></i><span> Guardar metadata</span>';
        }
    }
}

// ═══════════════════════════════════════════════════════════════
// 📦1170 — EXTRACCIÓN DE LA METADATA DESDE EL PDF
// ═══════════════════════════════════════════════════════════════
// El extractor (utils/furatExtractor.js, en el main process) lee el FURAT y
// devuelve la metadata que el formulario ya entiende. El owner revisa y
// guarda: NADA se guarda solo.
//
// La cola permite encadenar: "Extraer datos" abre el primer pendiente y
// "Guardar y siguiente" salta al siguiente.

var furatColaExtraccion = [];

function furatRutaNormalizada(p) {
    return p ? p.replace(/\\/g, '/').toLowerCase() : '';
}

// Los PDF de la biblioteca que todavía NO tienen metadata guardada.
function furatPendientesDeMetadata() {
    return (allFiles || []).filter(function (f) {
        if (!/\.pdf$/i.test(f.name || '')) return false;
        return !libraryMetadata[furatRutaNormalizada(f.path)];
    });
}

// El botón "Guardar y siguiente" dice cuántos quedan y se apaga cuando no hay.
function actualizarBotonGuardarSiguiente() {
    var btn = document.getElementById('editMetadataModalSaveNext');
    if (!btn) return;
    var n = (furatColaExtraccion || []).length;
    btn.disabled = n === 0;
    var span = btn.querySelector('span');
    if (span) span.textContent = n > 0 ? 'Guardar y siguiente (' + n + ')' : 'Guardar y siguiente';
}

// Pone la metadata en el formulario. Devuelve true si llenó algo.
// Los selects SOLO aceptan los valores que la UI ya tiene: si el extractor
// devuelve algo que no está en la lista, el campo se deja vacío (no se
// inventan opciones).
function aplicarMetadataAlForm(m) {
    if (!m) return false;
    var lleno = false;
    var set = function (id, valor) {
        if (!valor) return;
        var el = document.getElementById(id);
        if (!el) return;
        if (el.tagName === 'SELECT') {
            var existe = false;
            for (var i = 0; i < el.options.length; i++) {
                if (el.options[i].value === valor) { existe = true; break; }
            }
            if (!existe) return;
        }
        el.value = valor;
        lleno = true;
    };
    set('editMetadataAccidentDate', m.accidentDate);
    set('editMetadataSeverity', m.severity);
    set('editMetadataAccidentType', m.accidentType);
    set('editMetadataArea', m.area);
    set('editMetadataReportedBy', m.reportedBy);
    set('editMetadataDescription', m.description);
    return lleno;
}

// La pista de dónde salieron los datos (para que el owner sepa qué miró).
function furatPistaDeOrigen(texto) {
    var el = document.getElementById('editMetadataSourceHint');
    if (!el) return;
    el.textContent = texto || '';
}

// El botón "Extraer datos": arma la cola con los PDF sin metadata y abre el
// primero con el formulario ya leído.
function furatIniciarExtraccion() {
    var pendientes = furatPendientesDeMetadata();
    if (pendientes.length === 0) {
        showNotification('Todos los FURAT ya tienen metadata', 'info');
        return;
    }
    furatColaExtraccion = pendientes.slice();
    openEditMetadataModal(furatColaExtraccion.shift());
}

// Abrir el modal desde la fila de la tabla.
function furatEditarMetadataDeFila(path) {
    var destino = (allFiles || []).filter(function (x) {
        return furatRutaNormalizada(x.path) === furatRutaNormalizada(path);
    })[0];
    if (!destino) return;
    openEditMetadataModal(destino);
}

// Cancelar corta la cadena: no queda ningún pendiente abierto.
function furatCancelarExtraccion() {
    furatColaExtraccion = [];
    closeEditMetadataModal();
    actualizarBotonGuardarSiguiente();
}

function setupFuratExtraccion() {
    var btn = document.getElementById('extractFuratBtn');
    if (btn) btn.addEventListener('click', furatIniciarExtraccion);
}

// 📦693 — Context menu para PDFs (click derecho en fila de la tabla)
var documentContextMenuTarget = null; // { name, path, hasMetadata }

function setupDocumentContextMenu() {
    var documentList = document.getElementById('documentList');
    if (!documentList) return;
    documentList.addEventListener('contextmenu', (e) => {
        var tr = e.target.closest('tr[data-path]');
        if (!tr) return;
        e.preventDefault();
        var file = {
            name: tr.dataset.path.split(/[\\/]/).pop(),
            path: tr.dataset.path
        };
        showDocumentContextMenu(e.clientX, e.clientY, file);
    });
    // Botones del menu
    var viewBtn = document.getElementById('documentContextMenuView');
    var editBtn = document.getElementById('documentContextMenuEdit');
    if (viewBtn) {
        viewBtn.addEventListener('click', function () {
            var target = documentContextMenuTarget;
            hideDocumentContextMenu();
            if (target) selectDocument(target.path);
        });
    }
    if (editBtn) {
        editBtn.addEventListener('click', function () {
            var target = documentContextMenuTarget;
            hideDocumentContextMenu();
            if (target) openEditMetadataModal(target);
        });
    }
    // Click fuera cierra
    document.addEventListener('click', (e) => {
        var menu = document.getElementById('documentContextMenu');
        if (menu && menu.classList.contains('is-visible') && !menu.contains(e.target)) {
            hideDocumentContextMenu();
        }
    });
}

function showDocumentContextMenu(x, y, file) {
    var menu = document.getElementById('documentContextMenu');
    if (!menu) return;
    documentContextMenuTarget = file;
    var nameEl = document.getElementById('documentContextMenuName');
    if (nameEl) nameEl.textContent = file.name;
    menu.classList.add('is-visible');
    menu.style.left = x + 'px';
    menu.style.top = y + 'px';
    setTimeout(function () {
        var rect = menu.getBoundingClientRect();
        if (rect.right > window.innerWidth) {
            menu.style.left = (window.innerWidth - rect.width - 10) + 'px';
        }
        if (rect.bottom > window.innerHeight) {
            menu.style.top = (window.innerHeight - rect.height - 10) + 'px';
        }
    }, 0);
}

function hideDocumentContextMenu() {
    var menu = document.getElementById('documentContextMenu');
    if (menu) menu.classList.remove('is-visible');
    documentContextMenuTarget = null;
}

function setupCreateFolderModal() {
    var addPeriodBtn = document.getElementById('addPeriodBtn');
    var modal = document.getElementById('createFolderModal');
    var overlay = document.getElementById('createFolderModalOverlay');
    var closeBtn = document.getElementById('createFolderModalClose');
    var cancelBtn = document.getElementById('createFolderModalCancel');
    var submitBtn = document.getElementById('createFolderModalSubmit');
    var input = document.getElementById('createFolderInput');

    if (addPeriodBtn) addPeriodBtn.addEventListener('click', openCreateFolderModal);
    if (closeBtn) closeBtn.addEventListener('click', closeCreateFolderModal);
    if (cancelBtn) cancelBtn.addEventListener('click', closeCreateFolderModal);
    if (overlay) overlay.addEventListener('click', closeCreateFolderModal);
    if (input) {
        input.addEventListener('input', function () {
            if (submitBtn) submitBtn.disabled = !input.value.trim();
        });
        input.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' && input.value.trim()) {
                e.preventDefault();
                submitCreateFolder();
            }
        });
    }
    if (submitBtn) submitBtn.addEventListener('click', submitCreateFolder);
}

function openCreateFolderModal() {
    var modal = document.getElementById('createFolderModal');
    var input = document.getElementById('createFolderInput');
    var submitBtn = document.getElementById('createFolderModalSubmit');
    var contextEl = document.getElementById('createFolderContext');
    var parentNameEl = document.getElementById('createFolderParentName');
    if (!modal) return;
    modal.classList.remove('hidden');

    // 📦692 — Si hay activeFolder, mostrar el contexto "Se creará dentro de: X"
    // y guardar el parentPath para que submitCreateFolder lo use.
    if (contextEl && parentNameEl) {
        if (activeFolder) {
            var parentName = activeFolder.split(/[\\/]/).filter(Boolean).pop() || 'Carpeta';
            parentNameEl.textContent = parentName;
            contextEl.style.display = 'block';
        } else {
            contextEl.style.display = 'none';
        }
    }

    if (input) {
        input.value = '';
        setTimeout(function () { input.focus(); }, 50);
    }
    if (submitBtn) submitBtn.disabled = true;
}

function closeCreateFolderModal() {
    var modal = document.getElementById('createFolderModal');
    if (modal) modal.classList.add('hidden');
}

async function submitCreateFolder() {
    var input = document.getElementById('createFolderInput');
    var submitBtn = document.getElementById('createFolderModalSubmit');
    var name = input ? input.value.trim() : '';
    if (!name) return;

    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Creando...';
    }

    try {
        // 📦692 — Determinar el parent path: si hay activeFolder, crear adentro.
        // Si no, crear en el submódulo raíz.
        var parentPath = activeFolder || deriveSubmodulePath();
        if (!parentPath) {
            // Si no hay folders todavía, cargar la library primero
            await loadLibrary();
            parentPath = activeFolder || deriveSubmodulePath();
        }
        if (!parentPath) {
            showNotification('No se pudo resolver la ruta del submódulo 3.2.1', 'error');
            return;
        }
        var result = await callParentAPI('furat-create-folder', {
            submodulePath: parentPath,
            folderName: name
        });
        if (result && result.success) {
            showNotification('Carpeta "' + name + '" creada correctamente', 'success');
            closeCreateFolderModal();
            // Refrescar la biblioteca
            if (currentView === 'library') {
                loadLibrary();
            } else {
                switchView('library');
            }
        } else {
            var msg = (result && result.error && result.error.message) || 'Error desconocido';
            showNotification('Error: ' + msg, 'error');
        }
    } catch (e) {
        showNotification('Error al crear carpeta: ' + (e.message || 'desconocido'), 'error');
    } finally {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = '<i class="fas fa-folder-plus"></i><span> Crear carpeta</span>';
        }
    }
}

// Helper: deduce el submodulePath (ruta al 3.2.1) del path del primer folder.
// El backend (get-document-folders) retorna cada folder con su path completo.
// El path del folder raíz incluye el submodulePath como prefijo, así que
// podemos derivarlo eliminando el último segmento del path.
function deriveSubmodulePath() {
    if (!allFolders || allFolders.length === 0) return null;
    var firstPath = allFolders[0].path;
    if (!firstPath) return null;
    // El path termina con el nombre del folder (ej: "2017"). Eliminamos ese último segmento.
    var sep = firstPath.indexOf('\\') >= 0 ? '\\' : '/';
    var parts = firstPath.split(sep);
    parts.pop(); // eliminar nombre del folder
    return parts.join(sep);
}

function openUploadModal() {
    var modal = document.getElementById('uploadModal');
    if (!modal) return;
    modal.classList.remove('hidden');
    uploadState.modalOpen = true;
    renderUploadFilePreview();
    updateSubmitButtonState();
    // Focus en el primer input
    setTimeout(function () {
        var firstInput = document.getElementById('uploadAccidentDate');
        if (firstInput) firstInput.focus();
    }, 50);
}

function updateSubmitButtonState() {
    var submitBtn = document.getElementById('uploadModalSubmit');
    if (!submitBtn) return;
    var hasFile = !!uploadState.fileBase64;
    var form = document.getElementById('uploadForm');
    var formValid = form ? form.checkValidity() : false;
    submitBtn.disabled = !(hasFile && formValid);
}

function submitUpload() {
    var form = document.getElementById('uploadForm');
    if (!form) return;
    if (!form.checkValidity()) {
        form.reportValidity();
        return;
    }
    if (!uploadState.fileBase64) {
        showNotification('Adjuntá un archivo antes de subir', 'warning');
        return;
    }

    var formData = new FormData(form);
    var severityEl = form.querySelector('input[name="severity"]:checked');
    var params = getModuleParams();
    var payload = {
        companyName: params.companyName,
        moduleName: params.moduleName,
        submoduleName: params.submoduleName,
        file: {
            name: uploadState.file ? uploadState.file.name : '',
            type: uploadState.fileType,
            size: uploadState.fileSize,
            data: uploadState.fileBase64
        },
        metadata: {
            accidentDate: formData.get('accidentDate') || null,
            accidentType: formData.get('accidentType') || null,
            severity: severityEl ? severityEl.value : null,
            area: (formData.get('area') || '').toString().trim() || null,
            description: (formData.get('description') || '').toString().trim() || null,
            reportedBy: (formData.get('reportedBy') || '').toString().trim() || null
        }
    };

    var submitBtn = document.getElementById('uploadModalSubmit');
    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.querySelector('span').textContent = 'Subiendo...';
    }

    callParentAPI('furat-upload-file', payload)
        .then(function (result) {
            showNotification('FURAT subido correctamente: ' + (result.file ? result.file.name : ''), 'success');
            // Cerrar modal
            var modal = document.getElementById('uploadModal');
            if (modal) modal.classList.add('hidden');
            uploadState.modalOpen = false;
            if (form) form.reset();
            resetUploadState();
            // Refrescar dashboard + biblioteca
            if (currentView === 'dashboard') loadDashboard();
            else loadLibrary();
            // 📦659 — Refrescar analytics también (puede que el user esté en Biblioteca
            // y vaya a Resumen, queremos que vea los nuevos datos)
            loadAnalytics();
        })
        .catch(function (error) {
            console.error('[FURAT] Upload error:', error);
            showNotification('Error al subir: ' + (error.message || 'desconocido'), 'error');
        })
        .finally(function () {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.querySelector('span').textContent = 'Subir FURAT';
            }
            updateSubmitButtonState();
        });
}

// ═══════════════════════════════════════════════════════════════
// 📦1252 · LOS ACCIDENTES SIN RADICAR EN LA ARL
//
// La consulta la hace el MAIN (el renderer no habla con el portal):
// el 3.2.1 corre por el MISMO reloj/programador de la automatizacion
// (`furat-programacion-correr`) con la empresa actual. El main navega al
// portal de la ARL con la sesion viva, busca los accidentes sin radicar,
// guarda la tabla y avisa el resultado. Aca solo se pintan y se guarda el
// estado rico de la ultima consulta (para que sobreviva al reinicio).
//
// NADA se inventa: si la consulta falla, se dice por que; si la ARL no
// reporta ninguno, se dice eso (que es la buena noticia).
// ═══════════════════════════════════════════════════════════════

/** El boton del encabezado y el de la tarjeta: los dos preguntan lo mismo. */
function setupSinRadicar() {
    var btn = document.getElementById('consultarSinRadicarBtn');
    if (btn) btn.addEventListener('click', function () { consultarSinRadicar(); });
    var btnHeader = document.getElementById('consultarSinRadicarHeaderBtn');
    if (btnHeader) btnHeader.addEventListener('click', function () { consultarSinRadicar(); });
}

/**
 * 📦1256 · Pregunta a la ARL por los accidentes sin radicar por el MISMO
 * flujo persistente de la consulta automatica: el reloj corre para la
 * empresa actual (respeta "Mostrar las ventanas" de la configuracion),
 * guarda la tabla por empresa y deja el estado de la ultima consulta.
 * Si no hay sesion, conecta con lo guardado en el equipo (o avisa que se
 * conecte) y el error real se muestra, sin inventar nada.
 */
async function consultarSinRadicar() {
    var btn = document.getElementById('consultarSinRadicarBtn');
    var btnHeader = document.getElementById('consultarSinRadicarHeaderBtn');
    var hint = document.getElementById('sinRadicarHint');
    if (btn) btn.disabled = true;
    if (btnHeader) btnHeader.disabled = true;
    if (hint) hint.textContent = 'Consultando en la ARL...';
    try {
        var empresa = _empresaActualFurat();
        var res = await callParentAPI('furat-programacion-correr', { empresa: empresa });
        var motivo = errorDeCorridaFurat(res);
        await cargarAutoSinRadicar();
        await cargarUltimaAutoSinRadicar();
        if (motivo) {
            if (hint) hint.textContent = motivo;
            mostrarAvisoSinRadicar(motivo);
        }
    } catch (e) {
        console.error('[FURAT] Error en consultarSinRadicar:', e);
        // 📦1252-fix — Se muestra el motivo real (el mensaje del main ya lo trae):
        // un texto generico no le sirve a nadie.
        const motivo = (e && e.message) ? e.message : 'No se pudo consultar la ARL.';
        if (hint) hint.textContent = motivo;
        mostrarAvisoSinRadicar(motivo);
    } finally {
        if (btn) btn.disabled = false;
        if (btnHeader) btnHeader.disabled = false;
    }
}

/** Pinta la tabla de accidentes sin radicar. */
function renderSinRadicar(datos) {
    var hint = document.getElementById('sinRadicarHint');
    var panel = document.getElementById('sinRadicarPanel');
    var empresa = document.getElementById('sinRadicarEmpresa');
    var tabla = document.getElementById('sinRadicarTabla');
    var rango = document.getElementById('sinRadicarRango');
    var items = Array.isArray(datos.items) ? datos.items : [];
    var emp = datos.empresa || {};

    if (rango) rango.textContent = datos.rango || '';
    if (hint) {
        hint.textContent = items.length
            ? (items.length + (items.length === 1 ? ' accidente sin radicar' : ' accidentes sin radicar'))
            : 'Sin accidentes sin radicar';
    }

    if (empresa) {
        empresa.innerHTML = [
            ['Contrato', emp.contrato],
            ['Razón social', emp.razonSocial],
            ['Identificación', emp.identificacion]
        ].filter(function (p) { return p[1]; }).map(function (p) {
            return '<span>' + escapeHtml(p[0]) + ': <b>' + escapeHtml(String(p[1])) + '</b></span>';
        }).join('');
    }

    if (tabla) {
        tabla.innerHTML = items.length ? tablaSinRadicar(items) : vacioSinRadicar();
    }
    abrirPanelSinRadicar();
}

/** La tabla con los accidentes que la ARL todavia no tiene legalizados. */
function tablaSinRadicar(items) {
    var filas = items.map(function (it) {
        return '<tr>' +
            '<td>' + escapeHtml(String(it.numero || '—')) + '</td>' +
            '<td>' + escapeHtml(String(it.fechaOcurrencia || '—')) + '</td>' +
            '<td>' + escapeHtml(String(it.identificacion || '—')) + '</td>' +
            '<td>' + escapeHtml(String(it.tipoTrabajador || '—')) + '</td>' +
            '</tr>';
    }).join('');
    return '<div class="furat-table-wrapper"><table class="furat-table">' +
        '<thead><tr><th>Número</th><th>Fecha de ocurrencia</th><th>Identificación</th>' +
        '<th>Tipo de trabajador</th></tr></thead>' +
        '<tbody>' + filas + '</tbody></table></div>';
}

/** Sin accidentes sin radicar: es la buena noticia. */
function vacioSinRadicar() {
    return '<div class="furat-sinradicar__vacio">La ARL no reporta accidentes de trabajo sin radicar.</div>';
}

/** El aviso de error (dentro del panel, sin sacar lo que ya estaba). */
function mostrarAvisoSinRadicar(mensaje) {
    var tabla = document.getElementById('sinRadicarTabla');
    if (tabla) {
        tabla.innerHTML = '<div class="furat-sinradicar__error">' + escapeHtml(mensaje) + '</div>';
    }
    abrirPanelSinRadicar();
}

/** El panel EMERGENTE: se abre con la transicion (max-height + opacidad). */
function abrirPanelSinRadicar() {
    var panel = document.getElementById('sinRadicarPanel');
    if (!panel) return;
    panel.hidden = false;
    requestAnimationFrame(function () {
        panel.classList.add('furat-sinradicar__panel--abierto');
    });
}
// ═══════════════════════════════════════════════════════════════
// 📦1253 · LA CONSULTA AUTOMATICA (los mismos controles que el 3.2.3)
// ═══════════════════════════════════════════════════════════════
//
// Es la MISMA configuracion que la del 3.2.3 (prender la automatizacion,
// mostrar las ventanas, los dias, la hora, "Consultar ahora" y "Guardar"),
// con la paleta del 3.2.1 y en el estilo EMERGENTE del owner: el engranaje
// abre una fila que se crece (max-height + opacidad), no una seccion
// permanente.
//
// NADA se inventa: si el main no tiene configuracion, el panel queda con el
// valor por defecto (APAGADO) y lo dice. La empresa con la que se consulta
// la sabe el main (se la registra el 3.2.1 al abrirse): si no hay, el reloj no
// puede adivinar y lo avisa.

/** 📦1256 · El estado LOCAL de la configuración (igual patrón que autoEstado del 3.2.3). */
function _autoEstadoSinRadicar() {
    if (!window.__furatAutoSinRadicarConfig) {
        window.__furatAutoSinRadicarConfig = {
            activa: false,
            dias: [],
            diasElegidos: [],
            hora: '09:00',
            mostrarVentana: false,
            proxima: null,
            ultimaCorrida: null,
            aviso: ''
        };
    }
    return window.__furatAutoSinRadicarConfig;
}

function _empresaActualFurat() {
    try {
        var p = getModuleParams();
        return (p && p.companyName) || '';
    } catch (e) { return ''; }
}

/** '2026-12-22' o ISO -> 'mar 22-dic' (la fecha se lee, no se decodifica). */
function fechaLegibleFuratAutoSinRadicar(fecha) {
    var s = String(fecha === undefined || fecha === null ? '' : fecha);
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    var d = null;
    if (m) d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    else if (s) d = new Date(s);
    if (!d || isNaN(d.getTime())) return s;
    var dias = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
    var meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
    return dias[d.getDay()] + ' ' + d.getDate() + '-' + meses[d.getMonth()];
}

function _diasLegiblesFuratAutoSinRadicar(dias) {
    var nombres = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
    if (!dias || !dias.length) return 'ningún día';
    return dias.map(function (d) { return nombres[d] || ('día ' + d); }).join(' y ');
}

/** Pinta la configuración LOCAL: interruptores, días, hora, resumen y próxima. */
function pintarAutoSinRadicar() {
    var cfg = _autoEstadoSinRadicar();
    var activa = document.getElementById('autoSinRadicarActiva');
    if (activa) activa.checked = !!cfg.activa;
    var ventana = document.getElementById('autoSinRadicarVentana');
    if (ventana) ventana.checked = !!cfg.mostrarVentana;
    var ventanaResumen = document.getElementById('autoSinRadicarVentanaResumen');
    if (ventanaResumen) {
        ventanaResumen.textContent = cfg.mostrarVentana
            ? 'Encendida: se ve la ventana del portal mientras consulta.'
            : 'Apagada: la consulta corre igual, sin abrir ventanas.';
    }
    var hora = cfg.hora || '09:00';
    var inputHora = document.getElementById('autoSinRadicarHora');
    if (inputHora) inputHora.value = hora;
    var textoHora = document.getElementById('autoSinRadicarHoraTexto');
    if (textoHora) textoHora.textContent = hora;
    marcarHoraAutoSinRadicar(hora);
    var dias = document.getElementById('autoSinRadicarDias');
    if (dias) {
        var botones = dias.querySelectorAll('.furat-auto__dia');
        for (var i = 0; i < botones.length; i++) {
            var n = Number(botones[i].getAttribute('data-dia'));
            botones[i].setAttribute('aria-pressed', cfg.diasElegidos.indexOf(n) >= 0 ? 'true' : 'false');
        }
    }
    var resumen = document.getElementById('autoSinRadicarResumen');
    if (resumen) {
        if (!cfg.activa) {
            resumen.textContent = 'Apagada: cuando quieras, consultas a mano.';
        } else if (!cfg.diasElegidos.length) {
            resumen.textContent = 'Prendida, pero sin días marcados: no corre nunca.';
        } else {
            resumen.textContent = 'Corre los ' + _diasLegiblesFuratAutoSinRadicar(cfg.diasElegidos) +
                ' a las ' + (cfg.hora || '09:00') + '.';
        }
    }
    var proxima = document.getElementById('autoSinRadicarProxima');
    if (proxima) {
        proxima.textContent = 'Próxima: ' + (cfg.activa ? textoProximaAutoSinRadicar(cfg.proxima) : '—');
    }
    var estado = document.getElementById('autoSinRadicarEstado');
    if (estado) {
        var u = cfg.ultimaCorrida;
        if (u && u.fecha) {
            var txt = 'Última corrida: ' + fechaLegibleFuratAutoSinRadicar(u.fecha) +
                ' a las ' + (u.hora || '?');
            if (u.empresas !== undefined && u.empresas !== null && Number(u.ok) < Number(u.empresas)) {
                var fallo = (u.resultados && u.resultados[0] && u.resultados[0].mensaje) || '';
                txt += ' (con error' + (fallo ? ': ' + fallo : '') + ')';
            }
            estado.textContent = txt + '.';
        } else {
            estado.textContent = 'Todavía no corrió sola.';
        }
    }
    var aviso = document.getElementById('autoSinRadicarAviso');
    if (aviso) aviso.textContent = cfg.aviso || '';
}

/** 📦1256 · La consulta terminada (bien o mal) se guarda como estado RICO. */
async function guardarUltimaConsultaFuratAutoSinRadicar(extra) {
    var exp = window.__furatAutoSinRadicar;
    if (!exp || typeof exp.snapshot !== 'function') return false;
    if (extra && typeof extra === 'object' && typeof exp.actualizar === 'function') exp.actualizar(extra);
    var snap = exp.snapshot();
    if (!snap) return false;
    try {
        var res = await callParentAPI('furat-ultima-consulta-guardar', {
            empresa: snap.empresa,
            consulta: snap
        });
        return !!(res && res.success);
    } catch (e) {
        return false;
    }
}

/** Saca el mensaje real de una corrida del programador (o '' si salio bien). */
function errorDeCorridaFurat(res) {
    if (!res) return 'No se pudo consultar la ARL.';
    if (!res.success) {
        return (res.error && res.error.message) || 'No se pudo consultar la ARL.';
    }
    var data = res.data || {};
    if (Array.isArray(data.resultados) && data.resultados.length) {
        var malo = data.resultados.filter(function (r) { return r && r.ok === false; })[0];
        if (malo) return malo.mensaje || 'No se pudo consultar la ARL.';
    }
    if (data.ok === 0 && data.empresas === 0) {
        return (data.error && data.error.message) || 'No se pudo consultar la ARL.';
    }
    return '';
}

/** El panel: el engranaje, los dias, la hora, "ahora" y "guardar". */
/** 📦1256 · El avance REAL de la consulta, pintado en el botón "Automática". */
function iniciarProgresoFuratAutoSinRadicar() {
    var wrap = document.getElementById('autoSinRadicarWrap');
    if (!wrap || window.__furatProgListo) return;
    window.__furatProgListo = true;

    var FASES = ['Sesión', 'Contrato', 'Consulta', 'Resultado'];
    var TEXTO_ESTADO = { pending: 'En espera', running: 'En curso', done: 'Hecho', error: 'Falló' };

    function fasesVacias() {
        return FASES.map(function () { return { estado: 'pending', mensaje: '', logs: [] }; });
    }

    var st = {
        estado: 'reposo',
        empresa: '',
        fase: 0,
        pct: 0,
        mensaje: '',
        codigo: '',
        cantidad: 0,
        inicioTs: 0,
        finTs: 0,
        corrida: 0,
        origen: 'manual',
        fases: fasesVacias(),
        detalleAbierto: false,
        reloj: null
    };

    function empresaActual() {
        try {
            var p = getModuleParams();
            return (p && p.companyName) || '';
        } catch (e) { return ''; }
    }

    function hora() {
        var d = new Date();
        function dos(n) { return (n < 10 ? '0' : '') + n; }
        return dos(d.getHours()) + ':' + dos(d.getMinutes()) + ':' + dos(d.getSeconds());
    }

    function tiempoLegible(ms) {
        var s = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
        if (s < 60) return s + 's';
        var m = Math.floor(s / 60);
        var r = s % 60;
        return m + 'm ' + (r < 10 ? '0' : '') + r + 's';
    }

    function esc(texto) {
        return String(texto === undefined || texto === null ? '' : texto)
            .split('&').join('&amp;').split('<').join('&lt;').split('>').join('&gt;')
            .split('"').join('&quot;');
    }

    function agregarLog(indice, texto, nivel) {
        if (!texto) return;
        var f = st.fases[indice];
        if (!f) return;
        var ultimo = f.logs.length ? f.logs[f.logs.length - 1] : null;
        if (ultimo && ultimo.texto === texto && ultimo.nivel === (nivel || 'info')) return;
        f.logs.push({ hora: hora(), texto: String(texto), nivel: nivel || 'info' });
        if (f.logs.length > 30) f.logs.shift();
    }

    function detenerReloj() {
        if (st.reloj) { clearTimeout(st.reloj); st.reloj = null; }
    }

    function asegurarReloj() {
        if (st.reloj) return;
        function paso() {
            st.reloj = null;
            if (st.estado !== 'corriendo') return;
            pintar();
            if (st.estado === 'corriendo') st.reloj = setTimeout(paso, 1000);
        }
        st.reloj = setTimeout(paso, 1000);
    }

    function enCurso() { return st.estado === 'corriendo'; }
    function visible() { return st.estado === 'corriendo' || st.estado === 'terminado' || st.estado === 'error'; }

    function pintar() {
        var visiblePropio = visible();
        var terminado = st.estado === 'terminado';
        var conError = st.estado === 'error';
        var ajeno = st.estado === 'ajeno';

        wrap.classList.toggle('is-progreso', visiblePropio);
        wrap.classList.toggle('is-ajena', ajeno);
        wrap.classList.toggle('is-terminado', terminado);
        wrap.classList.toggle('is-error', conError);

        var ajena = document.getElementById('autoSinRadicarAjena');
        if (ajena) {
            ajena.textContent = st.empresa ? ('Consulta en curso · ' + st.empresa) : 'Consulta en curso';
        }

        var faseEl = document.getElementById('autoSinRadicarProgFase');
        var pctEl = document.getElementById('autoSinRadicarProgPct');
        var tiempoEl = document.getElementById('autoSinRadicarProgTiempo');
        var fillEl = document.getElementById('autoSinRadicarProgFill');
        var msgEl = document.getElementById('autoSinRadicarProgMsg');

        var pct = terminado ? 100 : Math.max(0, Math.min(100, Number(st.pct) || 0));
        if (faseEl) {
            if (terminado) faseEl.textContent = 'Consulta completada';
            else if (conError) {
                var nf = Number(st.fase) || 0;
                faseEl.textContent = (nf >= 1 && nf <= 4) ? ('Error en ' + FASES[nf - 1]) : 'Error en la consulta';
            } else {
                faseEl.textContent = FASES[(st.fase || 1) - 1] || FASES[0];
            }
        }
        if (pctEl) pctEl.textContent = conError ? (pct > 0 ? pct + '%' : '—') : (pct + '%');
        if (tiempoEl) {
            var fin = (terminado || conError) && st.finTs ? st.finTs : Date.now();
            tiempoEl.textContent = st.inicioTs ? tiempoLegible(fin - st.inicioTs) : '0s';
        }
        if (fillEl) fillEl.style.width = pct + '%';
        if (msgEl) {
            msgEl.textContent = st.mensaje || (terminado ? 'Consulta completada' : 'Preparando…');
        }

        var nodos = wrap.querySelectorAll('.furat-auto-prog-nodo');
        Array.prototype.forEach.call(nodos, function (n) {
            var f = Number(n.getAttribute('data-fase'));
            var fase = st.fases[f - 1];
            var est = fase ? fase.estado : 'pending';
            n.classList.toggle('is-done', est === 'done');
            n.classList.toggle('is-running', est === 'running');
            n.classList.toggle('is-error', est === 'error');
        });

        var detalle = document.getElementById('autoSinRadicarDetalle');
        var abierto = !!st.detalleAbierto && visiblePropio;
        if (detalle) {
            detalle.classList.toggle('is-open', abierto);
            detalle.setAttribute('aria-hidden', abierto ? 'false' : 'true');
        }
        if (visiblePropio) {
            var titulo = document.getElementById('autoSinRadicarDetalleTitulo');
            if (titulo) {
                titulo.textContent = terminado ? 'Consulta completada'
                    : (conError ? 'La consulta no se pudo completar' : 'Progreso de la consulta');
            }
            var emp = document.getElementById('autoSinRadicarDetalleEmpresa');
            if (emp) emp.textContent = st.empresa || empresaActual();
            var lista = document.getElementById('autoSinRadicarDetalleFases');
            if (lista) {
                var items = lista.children;
                Array.prototype.forEach.call(items, function (li, i) {
                    var fase = st.fases[i] || { estado: 'pending', logs: [] };
                    li.className = 'is-' + (fase.estado || 'pending');
                    var nombre = li.querySelector('.furat-auto-detalle-nombre');
                    if (nombre) nombre.textContent = FASES[i];
                    var est = li.querySelector('.furat-auto-detalle-estado');
                    if (est) est.textContent = TEXTO_ESTADO[fase.estado] || TEXTO_ESTADO.pending;
                    var logs = li.querySelector('.furat-auto-detalle-logs');
                    if (logs) {
                        logs.innerHTML = (fase.logs || []).map(function (l) {
                            return '<li class="is-' + esc(l.nivel || 'info') + '">' +
                                (l.hora ? '<span class="furat-auto-detalle-hora">' + esc(l.hora) + '</span>' : '') +
                                esc(l.texto || '') + '</li>';
                        }).join('');
                    }
                });
            }
        }
    }

    function reiniciar() {
        detenerReloj();
        st.estado = 'reposo';
        st.empresa = '';
        st.fase = 0;
        st.pct = 0;
        st.mensaje = '';
        st.codigo = '';
        st.cantidad = 0;
        st.inicioTs = 0;
        st.finTs = 0;
        st.corrida = 0;
        st.origen = 'manual';
        st.fases = fasesVacias();
        st.detalleAbierto = false;
    }

    function esDeOtraEmpresa(ev) {
        var mia = empresaActual();
        var suya = String((ev && ev.empresa) || '');
        return !!(mia && suya && mia !== suya);
    }

    function alIniciar(ev) {
        ev = ev || {};
        if (esDeOtraEmpresa(ev)) {
            reiniciar();
            st.estado = 'ajeno';
            st.empresa = String(ev.empresa || '');
            pintar();
            return;
        }
        reiniciar();
        st.estado = 'corriendo';
        st.empresa = String(ev.empresa || empresaActual());
        var tInicio = ev.fecha ? Date.parse(ev.fecha) : NaN;
        st.inicioTs = isFinite(tInicio) && tInicio > 0 ? tInicio : Date.now();
        st.corrida = Number(ev.corrida) || 0;
        st.origen = ev.origen || 'manual';
        st.mensaje = 'Iniciando la consulta…';
        agregarLog(0, 'Consulta iniciada (' + (st.origen === 'automatico' ? 'automática' : 'manual') + ')', 'info');
        asegurarReloj();
        pintar();
    }

    function alFase(ev) {
        if (!ev) return;
        if (st.corrida && ev.corrida && Number(ev.corrida) < st.corrida) return;
        if (esDeOtraEmpresa(ev)) {
            if (st.estado !== 'ajeno') {
                reiniciar();
                st.estado = 'ajeno';
                st.empresa = String(ev.empresa || '');
                pintar();
            }
            return;
        }
        if (!enCurso() && st.estado !== 'terminado' && st.estado !== 'error') {
            alIniciar({ empresa: ev.empresa, corrida: ev.corrida, origen: ev.origen || 'manual' });
        }
        if (st.estado === 'terminado') return;
        if (st.estado === 'error' && ev.estado !== 'error') return;

        var f = Math.max(1, Math.min(4, Number(ev.fase) || 1));
        if (ev.corrida && !st.corrida) st.corrida = Number(ev.corrida) || 0;
        for (var i = 0; i < f - 1; i++) {
            if (st.fases[i] && st.fases[i].estado !== 'done' && st.fases[i].estado !== 'error') {
                st.fases[i].estado = 'done';
            }
        }
        var estadoFase = 'running';
        if (ev.estado === 'done') estadoFase = 'done';
        else if (ev.estado === 'error') estadoFase = 'error';
        var fase = st.fases[f - 1];
        if (fase) {
            fase.estado = estadoFase;
            if (ev.mensaje) fase.mensaje = String(ev.mensaje);
        }
        if (ev.mensaje) agregarLog(f - 1, ev.mensaje, ev.nivel || 'info');
        st.fase = f;
        if (typeof ev.pct === 'number' && isFinite(ev.pct)) {
            st.pct = Math.max(Number(st.pct) || 0, Math.max(0, Math.min(100, Math.round(ev.pct))));
        }
        if (ev.mensaje) st.mensaje = String(ev.mensaje);
        if (ev.estado === 'error') {
            st.estado = 'error';
            st.finTs = Date.now();
            st.mensaje = String(ev.mensaje || 'No se pudo consultar la ARL.');
            detenerReloj();
        } else {
            st.estado = 'corriendo';
        }
        pintar();
    }

    function alFin(ev) {
        if (!ev) return;
        if (st.corrida && ev.corrida && Number(ev.corrida) < st.corrida) return;
        if (esDeOtraEmpresa(ev)) {
            if (st.estado === 'ajeno') { reiniciar(); pintar(); }
            return;
        }
        if (st.estado === 'terminado') return;
        if (!enCurso() && st.estado !== 'error') {
            alIniciar({ empresa: ev.empresa, corrida: ev.corrida, origen: ev.origen || 'manual' });
        }
        var tFin = ev.fecha ? Date.parse(ev.fecha) : NaN;
        st.finTs = isFinite(tFin) && tFin > 0 ? tFin : Date.now();
        detenerReloj();
        if (ev.ok) {
            st.estado = 'terminado';
            st.fase = 4;
            st.pct = 100;
            if (st.fases[3]) st.fases[3].estado = 'done';
            st.mensaje = st.mensaje || 'Consulta completada';
            var mc = /^(\d+)\s+accidentes?\s+sin\s+radicar/i.exec(st.mensaje);
            if (mc) st.cantidad = Number(mc[1]) || 0;
        } else {
            st.estado = 'error';
            st.mensaje = String(ev.error || st.mensaje || 'No se pudo consultar la ARL.');
            if (st.fase >= 1 && st.fase <= 4 && st.fases[st.fase - 1]) {
                st.fases[st.fase - 1].estado = 'error';
            }
        }
        pintar();
        // 📦1256 · La vista guarda el resultado RICO (con fases, tiempos y
        // mensaje real) apenas termina la consulta, sea automatica o manual.
        guardarUltimaConsultaFuratAutoSinRadicar();
    }

    function fasesCopia() {
        return (st.fases || []).map(function (f) {
            return {
                estado: f.estado || 'pending',
                mensaje: String(f.mensaje || ''),
                logs: (f.logs || []).map(function (l) {
                    return {
                        hora: String(l.hora || ''),
                        texto: String(l.texto || ''),
                        nivel: l.nivel || 'info'
                    };
                })
            };
        });
    }

    /** La consulta terminada, con la forma que guarda el almacen. */
    function snapshot() {
        if (st.estado !== 'terminado' && st.estado !== 'error') return null;
        var emp = st.empresa || empresaActual();
        if (!emp) return null;
        return {
            estado: st.estado,
            empresa: emp,
            fase: st.fase || 0,
            pct: st.pct || 0,
            mensaje: st.mensaje || (st.estado === 'terminado' ? 'Consulta completada' : 'No se pudo consultar la ARL.'),
            codigo: st.codigo || '',
            cantidad: Number(st.cantidad) || 0,
            inicioTs: st.inicioTs || 0,
            finTs: st.finTs || 0,
            origen: st.origen || 'manual',
            fases: fasesCopia(),
            validado: true
        };
    }

    /** Restaura la ultima consulta guardada si NO hay una corrida viva. */
    function aplicar(reg) {
        if (!reg || (reg.estado !== 'terminado' && reg.estado !== 'error')) return false;
        if (st.estado !== 'reposo') return false;
        var mia = empresaActual();
        if (reg.empresa && mia && reg.empresa !== mia) return false;
        var terminado = reg.estado === 'terminado';
        st.estado = reg.estado;
        st.empresa = reg.empresa || mia;
        st.fase = terminado ? 4 : Math.max(0, Math.min(4, Number(reg.fase) || 0));
        st.pct = terminado ? 100 : Math.max(0, Math.min(100, Number(reg.pct) || 0));
        st.mensaje = String(reg.mensaje || (terminado ? 'Consulta completada' : 'No se pudo consultar la ARL.'));
        st.codigo = String(reg.codigo || '');
        st.cantidad = Number(reg.cantidad) || 0;
        st.inicioTs = Number(reg.inicioTs) || 0;
        st.finTs = Number(reg.finTs) || 0;
        st.origen = reg.origen === 'automatico' ? 'automatico' : 'manual';
        st.corrida = 0;
        st.detalleAbierto = false;
        var base = fasesVacias();
        if (Array.isArray(reg.fases)) {
            for (var i = 0; i < base.length; i++) {
                var f = reg.fases[i];
                if (!f || typeof f !== 'object') continue;
                if (f.estado === 'running' || f.estado === 'done' || f.estado === 'error') {
                    base[i].estado = f.estado;
                }
                base[i].mensaje = String(f.mensaje || '');
                if (Array.isArray(f.logs)) {
                    base[i].logs = f.logs.slice(-30).map(function (l) {
                        var x = (l && typeof l === 'object') ? l : {};
                        return {
                            hora: String(x.hora || ''),
                            texto: String(x.texto || ''),
                            nivel: x.nivel || 'info'
                        };
                    });
                }
            }
        }
        st.fases = base;
        detenerReloj();
        pintar();
        return true;
    }

    function actualizar(extra) {
        if (!extra || typeof extra !== 'object') return;
        if (extra.cantidad !== undefined) st.cantidad = Number(extra.cantidad) || 0;
        if (extra.codigo !== undefined) st.codigo = String(extra.codigo || '');
        if (extra.mensaje) st.mensaje = String(extra.mensaje);
    }

    window.__furatAutoSinRadicar = {
        estado: st,
        snapshot: snapshot,
        aplicar: aplicar,
        actualizar: actualizar,
        pintar: pintar,
        enCurso: enCurso,
        empresaActual: empresaActual
    };

    window.addEventListener('message', function (ev) {
        var d = ev && ev.data;
        if (!d || d.type !== 'furat-evento' || d.canal !== 'progreso') return;
        var p = d.payload || {};
        if (p.tipo === 'inicio') alIniciar(p);
        else if (p.tipo === 'fase') alFase(p);
        else if (p.tipo === 'fin') alFin(p);
    });

    // Mientras corre, el clic en el botón abre el detalle; si no, la configuración.
    var btn = document.getElementById('autoSinRadicarBtn');
    if (btn) {
        btn.addEventListener('click', function (ev) {
            if (ev && ev.stopPropagation) ev.stopPropagation();
            if (visible()) {
                st.detalleAbierto = !st.detalleAbierto;
                if (st.detalleAbierto) {
                    var panel = document.getElementById('autoSinRadicarPanel');
                    if (panel) {
                        panel.classList.remove('is-open');
                        panel.setAttribute('aria-hidden', 'true');
                    }
                    wrap.classList.remove('is-open');
                    var gear = document.getElementById('autoSinRadicarGear');
                    if (gear) gear.setAttribute('aria-expanded', 'false');
                }
                pintar();
                return;
            }
            alternarPanelAutoSinRadicar();
        });
    }

    pintar();
}

function setupAutoSinRadicar() {
    var cfg = _autoEstadoSinRadicar();
    var gear = document.getElementById('autoSinRadicarGear');
    if (gear) {
        gear.addEventListener('click', function (ev) {
            if (ev && ev.stopPropagation) ev.stopPropagation();
            alternarPanelAutoSinRadicar();
        });
        gear.addEventListener('keydown', function (ev) {
            if (!ev || (ev.key !== 'Enter' && ev.key !== ' ' && ev.key !== 'Spacebar')) return;
            if (ev.preventDefault) ev.preventDefault();
            if (ev.stopPropagation) ev.stopPropagation();
            alternarPanelAutoSinRadicar();
        });
    }
    var activa = document.getElementById('autoSinRadicarActiva');
    if (activa) {
        activa.addEventListener('change', function () {
            cfg.activa = !!activa.checked;
            cfg.aviso = '';
            pintarAutoSinRadicar();
        });
    }
    var ventana = document.getElementById('autoSinRadicarVentana');
    if (ventana) {
        ventana.addEventListener('change', function () {
            cfg.mostrarVentana = !!ventana.checked;
            cfg.aviso = '';
            pintarAutoSinRadicar();
        });
    }
    var inputHora = document.getElementById('autoSinRadicarHora');
    if (inputHora) {
        inputHora.addEventListener('change', function () {
            cfg.hora = inputHora.value || '09:00';
            cfg.aviso = '';
            pintarAutoSinRadicar();
        });
    }
    var ahora = document.getElementById('autoSinRadicarAhora');
    if (ahora) ahora.addEventListener('click', function () { consultarAhoraAutoSinRadicar(); });
    var guardar = document.getElementById('autoSinRadicarGuardar');
    if (guardar) {
        guardar.addEventListener('click', async function () {
            var ok = await guardarAutoSinRadicar();
            cfg.aviso = ok
                ? ('Guardado. Quedó programado para ' + _diasLegiblesFuratAutoSinRadicar(cfg.diasElegidos) +
                    ' a las ' + (cfg.hora || '09:00') + '.')
                : 'No se pudo guardar. Probá de nuevo.';
            pintarAutoSinRadicar();
        });
    }
    var chip = document.getElementById('autoSinRadicarHoraChip');
    if (chip) chip.addEventListener('click', function () { alternarMenuHoraAutoSinRadicar(); });
    var dias = document.getElementById('autoSinRadicarDias');
    if (dias) {
        dias.addEventListener('click', function (ev) {
            var btn = ev.target && ev.target.closest ? ev.target.closest('.furat-auto__dia') : null;
            if (!btn) return;
            var d = Number(btn.getAttribute('data-dia'));
            var i = cfg.diasElegidos.indexOf(d);
            if (i >= 0) cfg.diasElegidos.splice(i, 1);
            else cfg.diasElegidos.push(d);
            cfg.diasElegidos.sort(function (a, b) { return a - b; });
            cfg.aviso = '';
            pintarAutoSinRadicar();
        });
    }
    document.addEventListener('click', function (ev) {
        var menu = document.getElementById('autoSinRadicarHoraMenu');
        if (menu && !menu.hidden) {
            var dentro = ev.target && ev.target.closest ? ev.target.closest('#autoSinRadicarHoraDd') : null;
            if (!dentro) cerrarMenuHoraAutoSinRadicar();
        }
        // 📦1256 · El desplegable se cierra al tocar por fuera del control.
        var panel = document.getElementById('autoSinRadicarPanel');
        var wrap = document.getElementById('autoSinRadicarWrap');
        var dentroWrap = ev.target && ev.target.closest ? ev.target.closest('#autoSinRadicarWrap') : null;
        if (panel && panel.classList.contains('is-open') && !dentroWrap) {
            alternarPanelAutoSinRadicar();
        }
        var detalle = document.getElementById('autoSinRadicarDetalle');
        if (detalle && detalle.classList.contains('is-open') && !dentroWrap) {
            detalle.classList.remove('is-open');
            detalle.setAttribute('aria-hidden', 'true');
        }
    });
    // 📦1256 · La corrida automatica del reloj termina aunque la vista este
    // abierta: al avisar el main se refresca el estado y la ultima consulta.
    if (!window.__furatAutoProgramacionListo) {
        window.__furatAutoProgramacionListo = true;
        window.addEventListener('message', function (ev) {
            var d = ev && ev.data;
            if (!d || d.type !== 'furat-evento' || d.canal !== 'programacion') return;
            cargarAutoSinRadicar();
            cargarUltimaAutoSinRadicar();
        });
    }
    // La empresa con la que se esta trabajando: el main la necesita para
    // saber a quien consultar (y para que el reloj sobreviva al cierre).
    try {
        var params = getModuleParams();
        if (params && params.companyName) {
            callParentAPI('furat-programacion-empresa', { empresa: params.companyName })
                .catch(function () { /* sin empresa: el reloj lo avisa */ });
        }
    } catch (e) { /* sin parametros */ }
    iniciarProgresoFuratAutoSinRadicar();
    cargarAutoSinRadicar();
    cargarUltimaAutoSinRadicar();
}

/** Abrir y cerrar el desplegable flotante (el mismo modelo del 3.2.3). */
function alternarPanelAutoSinRadicar() {
    var panel = document.getElementById('autoSinRadicarPanel');
    var wrap = document.getElementById('autoSinRadicarWrap');
    var gear = document.getElementById('autoSinRadicarGear');
    var btn = document.getElementById('autoSinRadicarBtn');
    var detalle = document.getElementById('autoSinRadicarDetalle');
    if (!panel) return;
    if (panel.classList.contains('is-open')) {
        panel.classList.remove('is-open');
        panel.setAttribute('aria-hidden', 'true');
        if (wrap) wrap.classList.remove('is-open');
        if (gear) gear.setAttribute('aria-expanded', 'false');
        if (btn) btn.setAttribute('aria-expanded', 'false');
        return;
    }
    if (detalle) {
        detalle.classList.remove('is-open');
        detalle.setAttribute('aria-hidden', 'true');
    }
    panel.classList.add('is-open');
    panel.setAttribute('aria-hidden', 'false');
    if (wrap) wrap.classList.add('is-open');
    if (gear) gear.setAttribute('aria-expanded', 'true');
    if (btn) btn.setAttribute('aria-expanded', 'true');
}

/** El menu de la hora: 96 casillas (cada cuarto de hora), como el 3.2.3. */
function construirMenuHoraAutoSinRadicar() {
    var menu = document.getElementById('autoSinRadicarHoraMenu');
    if (!menu || menu.getAttribute('data-lleno') === '1') return;
    var html = '';
    for (var h = 0; h < 24; h++) {
        for (var q = 0; q < 4; q++) {
            var min = q * 15;
            var valor = (h < 10 ? '0' + h : String(h)) + ':' + (min < 10 ? '0' + min : String(min));
            html += '<button type="button" class="furat-auto__hora-opcion" role="option" aria-selected="false" data-hora="' +
                valor + '">' + valor + '</button>';
        }
    }
    menu.innerHTML = html;
    menu.setAttribute('data-lleno', '1');
    menu.addEventListener('click', function (ev) {
        var op = ev.target && ev.target.closest ? ev.target.closest('.furat-auto__hora-opcion') : null;
        if (!op) return;
        var v = op.getAttribute('data-hora') || '09:00';
        var cfg = _autoEstadoSinRadicar();
        cfg.hora = v;
        cfg.aviso = '';
        var inputHora = document.getElementById('autoSinRadicarHora');
        if (inputHora) inputHora.value = v;
        var textoHora = document.getElementById('autoSinRadicarHoraTexto');
        if (textoHora) textoHora.textContent = v;
        marcarHoraAutoSinRadicar(v);
        pintarAutoSinRadicar();
        cerrarMenuHoraAutoSinRadicar();
    });
}

function alternarMenuHoraAutoSinRadicar() {
    var menu = document.getElementById('autoSinRadicarHoraMenu');
    var chip = document.getElementById('autoSinRadicarHoraChip');
    if (!menu) return;
    if (!menu.hidden) {
        cerrarMenuHoraAutoSinRadicar();
        return;
    }
    construirMenuHoraAutoSinRadicar();
    var textoHora = document.getElementById('autoSinRadicarHoraTexto');
    marcarHoraAutoSinRadicar(textoHora ? textoHora.textContent : '09:00');
    menu.hidden = false;
    if (chip) chip.setAttribute('aria-expanded', 'true');
}

function cerrarMenuHoraAutoSinRadicar() {
    var menu = document.getElementById('autoSinRadicarHoraMenu');
    var chip = document.getElementById('autoSinRadicarHoraChip');
    if (menu) menu.hidden = true;
    if (chip) chip.setAttribute('aria-expanded', 'false');
}

function marcarHoraAutoSinRadicar(valor) {
    var opciones = document.querySelectorAll('#autoSinRadicarHoraMenu .furat-auto__hora-opcion');
    for (var i = 0; i < opciones.length; i++) {
        opciones[i].setAttribute('aria-selected', opciones[i].getAttribute('data-hora') === valor ? 'true' : 'false');
    }
}

/** El estado del reloj, pintado en el panel. */
async function cargarAutoSinRadicar() {
    var cfg = _autoEstadoSinRadicar();
    var res = null;
    try {
        res = await callParentAPI('furat-programacion-estado', {});
    } catch (e) {
        res = null;
    }
    var d = (res && res.data) || {};
    cfg.activa = !!d.activa;
    cfg.dias = Array.isArray(d.dias) ? d.dias.slice() : [];
    cfg.diasElegidos = cfg.dias.slice();
    cfg.hora = d.hora || '09:00';
    cfg.mostrarVentana = !!d.mostrarVentana;
    cfg.proxima = d.proxima || null;
    cfg.ultimaCorrida = d.ultimaCorrida || null;
    cfg.aviso = '';
    pintarAutoSinRadicar();
}

/** El resumen de la fila principal (que dice si corre y cuando). */
function pintarResumenAutoSinRadicar(d) {
    var resumen = document.getElementById('autoSinRadicarResumen');
    if (!resumen) return;
    var dias = Array.isArray(d.dias) ? d.dias : [];
    var nombres = { 0: 'domingo', 1: 'lunes', 2: 'martes', 3: 'miércoles', 4: 'jueves', 5: 'viernes', 6: 'sábado' };
    var lista = dias.map(function (n) { return nombres[n] || ''; }).filter(function (t) { return !!t; });
    if (!d.activa) {
        resumen.textContent = 'Apagada: cuando quieras, consultas a mano.';
        return;
    }
    if (!lista.length) {
        resumen.textContent = 'Prendida, pero sin días marcados: no corre nunca.';
        return;
    }
    resumen.textContent = 'Corre los ' + lista.join(' y ') + ' a las ' + (d.hora || '09:00') + '.';
}

/** El resumen de la fila de las ventanas. */
function pintarResumenVentanaAutoSinRadicar(d) {
    var resumen = document.getElementById('autoSinRadicarVentanaResumen');
    if (!resumen) return;
    resumen.textContent = d.mostrarVentana
        ? 'Encendida: se ve la ventana del portal mientras consulta.'
        : 'Apagada: la consulta corre igual, sin abrir ventanas.';
}

/** La proxima corrida (en el engranaje). */
function pintarProximaAutoSinRadicar(d) {
    var proxima = document.getElementById('autoSinRadicarProxima');
    if (!proxima) return;
    proxima.textContent = 'Próxima: ' + textoProximaAutoSinRadicar(d.proxima);
}

/** "lun 21/12 09:00" (o un guion si no hay). */
function textoProximaAutoSinRadicar(iso) {
    if (!iso) return '—';
    var f = new Date(iso);
    if (isNaN(f.getTime())) return '—';
    var dias = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
    var dd = String(f.getDate());
    if (dd.length < 2) dd = '0' + dd;
    var mm = String(f.getMonth() + 1);
    if (mm.length < 2) mm = '0' + mm;
    var hh = String(f.getHours());
    if (hh.length < 2) hh = '0' + hh;
    var mi = String(f.getMinutes());
    if (mi.length < 2) mi = '0' + mi;
    return dias[f.getDay()] + ' ' + dd + '/' + mm + ' ' + hh + ':' + mi;
}

/** Guardar la configuracion (el main la escribe en su archivo). */
async function guardarAutoSinRadicar() {
    var cfg = _autoEstadoSinRadicar();
    var activa = document.getElementById('autoSinRadicarActiva');
    var ventana = document.getElementById('autoSinRadicarVentana');
    var inputHora = document.getElementById('autoSinRadicarHora');
    if (activa) cfg.activa = !!activa.checked;
    if (ventana) cfg.mostrarVentana = !!ventana.checked;
    if (inputHora && inputHora.value) cfg.hora = inputHora.value;
    try {
        var res = await callParentAPI('furat-programacion-guardar', {
            activa: !!cfg.activa,
            dias: cfg.diasElegidos.slice(),
            hora: cfg.hora || '09:00',
            mostrarVentana: !!cfg.mostrarVentana
        });
        if (res && res.success && res.data) {
            var d = res.data;
            if (d.activa !== undefined) cfg.activa = !!d.activa;
            if (Array.isArray(d.dias)) {
                cfg.dias = d.dias.slice();
                cfg.diasElegidos = cfg.dias.slice();
            }
            if (d.hora) cfg.hora = d.hora;
            if (d.mostrarVentana !== undefined) cfg.mostrarVentana = !!d.mostrarVentana;
            if (d.proxima !== undefined) cfg.proxima = d.proxima || null;
        }
        var ok = !!(res && res.success);
        if (!ok) cfg.aviso = (res && res.error && res.error.message) || 'No se pudo guardar.';
        pintarAutoSinRadicar();
        return ok;
    } catch (e) {
        cfg.aviso = (e && e.message) ? e.message : 'No se pudo guardar.';
        pintarAutoSinRadicar();
        return false;
    }
}

/** "Consultar ahora": guarda lo que se ve en el panel y corre por el reloj. */
async function consultarAhoraAutoSinRadicar() {
    var btnAhora = document.getElementById('autoSinRadicarAhora');
    if (btnAhora && btnAhora.disabled) return;
    if (btnAhora) btnAhora.disabled = true;
    var cfg = _autoEstadoSinRadicar();
    cfg.aviso = 'Consultando en la ARL...';
    pintarAutoSinRadicar();
    try {
        // Lo que se ve en el panel es lo que corre: la visibilidad de las
        // ventanas y los dias se guardan ANTES de consultar.
        var guardado = await guardarAutoSinRadicar();
        if (!guardado) return;
        var empresa = _empresaActualFurat();
        var res = await callParentAPI('furat-programacion-correr', { empresa: empresa });
        var motivoError = errorDeCorridaFurat(res);
        await cargarAutoSinRadicar();
        await cargarUltimaAutoSinRadicar();
        if (motivoError) {
            cfg.aviso = motivoError;
            var hint = document.getElementById('sinRadicarHint');
            if (hint) hint.textContent = motivoError;
            mostrarAvisoSinRadicar(motivoError);
        } else {
            var okMsg = '';
            if (res && res.data && Array.isArray(res.data.resultados) && res.data.resultados[0]) {
                okMsg = res.data.resultados[0].mensaje || '';
            }
            cfg.aviso = okMsg ? ('Consulta terminada: ' + okMsg + '.') : 'Consulta terminada.';
        }
        pintarAutoSinRadicar();
    } catch (e) {
        var motivo = (e && e.message) ? e.message : 'No se pudo consultar la ARL.';
        cfg.aviso = motivo;
        var hintErr = document.getElementById('sinRadicarHint');
        if (hintErr) hintErr.textContent = motivo;
        mostrarAvisoSinRadicar(motivo);
        pintarAutoSinRadicar();
    } finally {
        if (btnAhora) btnAhora.disabled = false;
    }
}

/**
 * La ultima consulta guardada (la de la corrida automatica o manual). Asi el
 * 3.2.1 muestra lo que ya se consulto, sin pegarle a la ARL otra vez: la
 * tabla sale de `furat-sin-radicar-ultimo` y el estado/error de la ultima
 * corrida sale del almacen de ultima consulta.
 */
async function cargarUltimaAutoSinRadicar() {
    var empresa = _empresaActualFurat();
    var rica = null;
    try {
        var resR = await callParentAPI('furat-ultima-consulta-leer', { empresa: empresa });
        rica = (resR && resR.data && resR.data.ultima) || null;
        if (rica && rica.empresa && empresa && rica.empresa !== empresa) rica = null;
    } catch (e) { rica = null; }
    if (rica) {
        var exp = window.__furatAutoSinRadicar;
        if (exp && typeof exp.aplicar === 'function') exp.aplicar(rica);
    }
    var u = null;
    try {
        var res = await callParentAPI('furat-sin-radicar-ultimo', { empresa: empresa });
        u = (res && res.data && res.data.ultima) || null;
    } catch (e) { u = null; }
    // 📦1258 · Las cards del Resumen salen de ESTA consulta: si la última
    // corrida falló no se pinta una tabla vieja como si fuera vigente.
    furatKpiState.arlError = !!(rica && rica.estado === 'error');
    furatKpiState.arl = (!furatKpiState.arlError && u && u.datos) ? u : null;
    renderFuratCards();
    var rango = document.getElementById('sinRadicarRango');
    var hint = document.getElementById('sinRadicarHint');
    if (rica && rica.estado === 'error') {
        // La ultima consulta fallo: se ve el motivo real, no una tabla vieja
        // como si la ultima consulta hubiera sido buena.
        var msg = rica.mensaje || 'No se pudo consultar la ARL.';
        if (hint) hint.textContent = msg;
        if (rango) rango.textContent = '';
        mostrarAvisoSinRadicar(msg);
        return;
    }
    if (!u || !u.datos) {
        if (rica && rica.estado === 'terminado' && hint) {
            hint.textContent = rica.mensaje || 'Consulta completada';
        }
        return;
    }
    renderSinRadicar(u.datos);
    var items = Array.isArray(u.datos.items) ? u.datos.items : [];
    var fecha = fechaLegibleFuratAutoSinRadicar(u.fecha || (rica && rica.finTs) || '');
    if (rango && fecha) {
        rango.textContent = (rango.textContent ? rango.textContent + ' · ' : '') + 'consulta del ' + fecha;
    }
    // La tabla ya se pinto: completa la cantidad real del estado rico.
    var exp2 = window.__furatAutoSinRadicar;
    if (exp2 && typeof exp2.snapshot === 'function') {
        var snap = exp2.snapshot();
        if (snap && snap.estado === 'terminado' && !snap.cantidad) {
            exp2.actualizar({ cantidad: items.length });
            guardarUltimaConsultaFuratAutoSinRadicar();
        }
    }
}
