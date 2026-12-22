/* ==========================================================
   K+AIR Sección 3.2.3 — Registro y Análisis Estadístico
   JavaScript Logic
   ========================================================== */

(function kairSection323() {
  'use strict';


  /* ---- Almacén mutable de datos (solo lo que hay en el Excel) ---- */
  let DATA = [];

  /* ---- Estado del módulo ---- */
  const moduleState = {
    companyName: '',
    isLoaded: false,
    isEmpty: false,
    archivo: '',          // 📦 1230: el Excel que se está leyendo
    rutaArchivo: '',     // 📦 1231: la ruta completa (para abrir la carpeta)          // 📦 1230: el Excel que se está leyendo
    ultimaRutaLeida: '', // 📦1240: el Excel que se acaba de leer (no se relee)
    ultimaLecturaTs: 0   // 📦1240: cuándo se leyó (para no releerlo)
  };

  /* ---- Definición de columnas ---- */
  // 📦 1230 · La forma del registro (19 valores) es un CONTRATO con el
  // lector (utils/registroEstadisticoExcel.js) y con los índices que usa el render.
  // 📦 1230: fuera la columna Sexo (el Excel de Colmena no la trae y la base
  // de personal tampoco la tiene) y entra Días IT (que sí trae).
  const COLUMNS = [
    { key: 0, label: 'Año' },
    { key: 1, label: 'Fecha' },
    { key: 2, label: 'Mes' },
    { key: 3, label: 'Ciudad' },
    { key: 4, label: 'Evento' },
    { key: 5, label: 'Nombre Completo' },
    { key: 6, label: 'Identificación' },
    { key: 7, label: 'Cargo' },
    { key: 8, label: 'Tipo Evento' },
    { key: 9, label: 'Severidad' },
    { key: 10, label: 'Estado' },
    { key: 11, label: 'Mortal' },
    { key: 12, label: 'Parte Afectada' },
    { key: 13, label: 'Mecanismo' },
    { key: 14, label: 'Lugar' },
    { key: 15, label: 'Agente' },
    { key: 16, label: 'Tipo Lesión' },
    { key: 17, label: 'Descripción' },
    { key: 18, label: 'Días IT' },
  ];

  const MONTHS = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  const MONTH_SHORT = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];

  /* ==========================================================
     📦 1241 — LOS TOKENS DEL TEMA (claro / oscuro)
     Los colores de las series de los gráficos estaban ESCRITOS A MANO
     (#2057b8, #1bb888, #e7a224...). El módulo sí se remapeaba a la paleta
     oscura, pero las series no: con el tema oscuro quedaban barras
     oscuras sobre fondo oscuro. Ahora el color sale de la hoja de estilos
     (fuente única de verdad), con el mismo patrón que usan 3.1.4
     Severidad y 6.1.2 Identificación de Peligros.
     ========================================================== */
  function tok(name, fallback) {
    const host = document.querySelector('.kair-s323') || document.documentElement;
    let v = '';
    try { v = getComputedStyle(host).getPropertyValue(name).trim(); } catch (e) { v = ''; }
    return v || fallback || '';
  }

  function palette() {
    return {
      primary: tok('--k-primary', '#2057b8'),
      success: tok('--k-success', '#1bb888'),
      warning: tok('--k-warning', '#e7a224'),
      danger:  tok('--k-danger',  '#da5563'),
      info:    tok('--k-info',    '#3f7fbf'),
      purple:  tok('--k-purple',  '#6d5bb8'),
      muted:   tok('--k-text-muted', '#748096')
    };
  }

  /**
   * 📦 1241 — El color de cada severidad es SEMÁNTICO, no "el que toque en la
   * lista": Muy leve verde, Leve azul, Alta inmediata ámbar, Severo rojo.
   * Antes el doughnut pintaba POR POSICIÓN y el verde caía sobre la
   * severidad que tocara, sin que nadie lo supiera.
   */
  function colorSeveridad(nombre, pal) {
    const n = String(nombre || '').toLowerCase();
    if (n.indexOf('muy leve') !== -1) return pal.success;
    if (n === 'leve') return pal.info;
    if (n.indexOf('alta') !== -1) return pal.warning;
    if (n.indexOf('severo') !== -1) return pal.danger;
    return pal.purple;
  }

  /* ==========================================================
     HELPERS DE EMPRESA Y CARGA DE DATOS
     ========================================================== */

  function getCurrentCompany() {
    if (window.currentCompany && window.currentCompany !== 'default_company') return window.currentCompany;
    if (window.rendererState && window.rendererState.selectedCompany) return window.rendererState.selectedCompany;
    if (window.currentModule && window.currentModule.company) return window.currentModule.company;
    const domEl = document.getElementById('company-name');
    if (domEl && domEl.textContent && domEl.textContent.trim() !== 'Empresa') return domEl.textContent.trim();
    return localStorage.getItem('currentCompanyName') || '';
  }

  /** 📦1247 — La misma empresa (sin importar espacios ni mayúsculas). */
  function _mismaEmpresa(a, b) {
    return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
  }

  // 📦1238: `rutaPreferida` es el Excel que se acaba de descargar de la ARL.
  // Si viene, se lee ESA ruta exacta (aunque otro archivo de la carpeta tenga
  // un mtime mas nuevo); si no viene, se busca el mas reciente como siempre.
  /**
   * 📦1240 — El error del IPC viene como objeto {code, message}. Con
   * String(error) salia "[object Object]" y el owner veia un error rojo sin
   * saber que habia pasado: ahora se muestra el mensaje de verdad.
   */
  function _textoError(error) {
    if (!error) return 'error del IPC';
    if (typeof error === 'string') return error;
    if (typeof error.message === 'string' && error.message) {
      return error.code ? (String(error.code) + ': ' + error.message) : error.message;
    }
    try { return JSON.stringify(error); } catch (e) { return String(error); }
  }

  /**
   * 📦1239 — Cuando la lectura viene de una descarga, la app AVISA que ya leyo
   * el Excel y que la tabla quedo actualizada (no solo que se descargo).
   */
  function _avisoLectura(rutaPreferida, result, motivo) {
    // 📦1248: la fase 4 del botón se completa cuando termina la lectura real
    // (también si la vista se abrió con la validación ya en curso).
    _progresoValidacionArl(result, motivo);
    if (!rutaPreferida) return;                 // solo tras una descarga
    const archivo = (result && result.file) ||
      (result && result.ruta ? String(result.ruta).split(/[\\/]/).pop() : '') ||
      'el Excel descargado';
    const donde = (result && result.ruta) ? result.ruta : rutaPreferida;
    if (result && result.success && result.data && result.data.length > 0) {
      const n = result.data.length;
      mostrarAvisoArl(
        'Excel leido y tabla actualizada (' + n + ' registro' + (n === 1 ? '' : 's') + ')',
        donde,
        donde ? carpetaDe(donde) : '',
        false
      );
      return;
    }
    if (result && result.success && result.isEmpty) {
      mostrarAvisoArl('Excel leido (sin registros)', donde, donde ? carpetaDe(donde) : '', false);
      return;
    }
    mostrarAvisoArl(
      'No se pudo leer el Excel',
      (motivo ? motivo + ': ' : '') + 'la tabla queda vacía. Archivo: ' + archivo,
      '',
      true
    );
  }
  async function cargarDatosEmpresa(rutaPreferida) {
    // 📦1240: la misma descarga se pide dos veces (el aviso de estado y el
    // fin del export): el archivo recien leido NO se relee, asi que el
    // aviso de "leido y tabla actualizada" sale UNA sola vez.
    if (rutaPreferida && moduleState.ultimaRutaLeida === rutaPreferida &&
        (Date.now() - moduleState.ultimaLecturaTs) < 5000) {
      const cargando = document.getElementById('kLoadingState');
      if (cargando) cargando.style.display = 'none';
      return;
    }
    if (rutaPreferida) {
      moduleState.ultimaRutaLeida = rutaPreferida;
      moduleState.ultimaLecturaTs = Date.now();
    }
    const companyName = getCurrentCompany();
    moduleState.companyName = companyName;

    const chip = document.getElementById('kCompanyName');
    if (chip) chip.textContent = companyName || '';

    const loading = document.getElementById('kLoadingState');
    const content = document.getElementById('kDataContent');
    const empty = document.getElementById('kEmptyState');
    if (loading) loading.style.display = 'flex';
    if (content) content.style.display = 'none';
    if (empty) empty.style.display = 'none';

    if (!companyName || !window.electronAPI || !window.electronAPI.registroEstadisticoCargarDatos) {
      // 📦 1244 — Sin la API de Electron (la maqueta del navegador): el
      // modulo NO lleva datos dentro. La tabla queda vacia, como cuando la
      // lectura del Excel falla: el 3.2.3 muestra SOLO lo que hay en el
      // archivo de la empresa.
      DATA = [];
      moduleState.isEmpty = true;
      _finalizarCarga();
      return;
    }

    try {
      const result = await window.electronAPI.registroEstadisticoCargarDatos(
        companyName,
        (typeof rutaPreferida === 'string' && rutaPreferida) ? rutaPreferida : null
      );
      // 📦 1244 — La lectura es ASÍNCRONA (viene por la API): si el
      // módulo se reabrió mientras se leía, esta carga ya no pinta: la
      // nueva manda (mismo guard que el del resize).
      if (window.__kairS323Sesion !== _sesion) return;
      if (result.success && result.data && result.data.length > 0) {
        DATA = result.data;
        moduleState.isEmpty = false;
        // 📦 1230: el archivo del que salión los datos (el de la ARL o el de la empresa)
        moduleState.archivo = result.file || '';
        // 📦 1231: la ruta completa (dónde está el archivo de verdad).
        moduleState.rutaArchivo = result.ruta || '';
        // 📦1239: la app dice que leyo el Excel y que la tabla quedo al dia.
        _avisoLectura(rutaPreferida || '', result, '');
        if (result.avisos && result.avisos.length) {
          console.warn('[3.2.3] ' + result.avisos.join(' | '));
        }
      } else if (result.success && result.isEmpty) {
        DATA = [];
        moduleState.isEmpty = true;
        moduleState.archivo = '';
        _avisoLectura(rutaPreferida || '', result, '');
      } else {
        // 📦1240: el motivo se lee del objeto {code, message}: antes salia
        // "[object Object]" y el owner no sabia que habia pasado.
        const motivo = _textoError(result.error);
        console.warn('[3.2.3] IPC error:', motivo);
        moduleState.ultimaRutaLeida = '';
        moduleState.ultimaLecturaTs = 0;
        _avisoLectura(rutaPreferida || '', result, motivo);
        // 📦 1244 — La tabla queda VACÍA: el módulo NO lleva datos
        // dentro. Los 77 registros que estaban aquí eran filas REALES del
        // Excel del cliente: un respaldo automático hacía que una captura
        // de la tabla pareciera el dato del cliente en una auditoría.
        DATA = [];
        moduleState.isEmpty = true;
      }
    } catch (err) {
      console.error('[3.2.3] Error al cargar datos:', err);
      _avisoLectura(rutaPreferida || '', null, String((err && err.message) || err));
      // 📦 1244 — Igual que en el camino del error: la tabla queda VACÍA.
      DATA = [];
      moduleState.isEmpty = true;
    }

    _finalizarCarga();
  }

  function _finalizarCarga() {
    const loading = document.getElementById('kLoadingState');
    const content = document.getElementById('kDataContent');
    const empty = document.getElementById('kEmptyState');

    if (loading) loading.style.display = 'none';

    if (moduleState.isEmpty) {
      if (empty) {
        const title = document.getElementById('kEmptyTitle');
        const desc = document.getElementById('kEmptyDesc');
        if (title) title.textContent = `No hay registros para ${moduleState.companyName || 'esta empresa'}`;
        if (desc) desc.textContent = 'No se encontró el archivo Excel en la carpeta "3.2.3 Registro Estadístico". Conecta con la ARL y descarga el Excel de accidentes para ver los datos.';
        empty.style.display = 'flex';
      }
    } else {
      if (content) content.style.display = 'block';
      populateTableFilters();
      renderTable();
      updateTabBadges();
      populateDashFilters();
    }
    // 📦 1230: el chip dice qué archivo se está leyendo.
    const fuente = document.getElementById('kFuenteArchivo');
    pintarFuente();

    moduleState.isLoaded = true;
  }

  /* ==========================================================
     TABLA DE DATOS (Vista de Datos)
     ========================================================== */
  const PAGE_SIZE_VENTANA = 15;
  const PAGE_SIZE_MAXIMIZADA = 50;
  const ANCHO_MAXIMIZADO = 1360;  // mismo umbral de "maximizada" que usa el repo
  const _sesion = {};             // identifica ESTA carga del módulo
  let _ventanaMaximizada = false; // estado real de la ventana (se consulta a Electron, asíncrono)
  let _timerResize = null;

  const tState = {
    search: '',
    filters: { anio: '', severidad: '', evento: '', ciudad: '' },
    sort: { col: -1, asc: true },
    page: 1,
    pageSize: PAGE_SIZE_VENTANA,
  };

  /* ---- Paginación adaptativa: 15 filas en ventana, 50 maximizada ---- */
  function esVentanaMaximizada() {
    return _ventanaMaximizada === true || (window.innerWidth || 0) >= ANCHO_MAXIMIZADO;
  }

  // Ajusta el tamaño de página al estado de la ventana. Devuelve true si cambió.
  function sincronizarPageSize() {
    const nuevo = esVentanaMaximizada() ? PAGE_SIZE_MAXIMIZADA : PAGE_SIZE_VENTANA;
    if (nuevo === tState.pageSize) return false;
    tState.pageSize = nuevo;
    // Al volver a 15 puede que la página actual ya no exista: se recorta al último posible
    const paginas = Math.ceil(getFilteredData().length / tState.pageSize) || 1;
    if (tState.page > paginas) tState.page = paginas;
    return true;
  }

  function aplicarPageSize() {
    if (!document.getElementById('kTableBody')) return; // el módulo ya no está montado
    if (sincronizarPageSize()) renderTable();
  }

  function consultarVentanaMaximizada() {
    const api = window.electronAPI;
    // sin puente Electron (vista suelta) la decisión queda en el ancho, que sí se mide
    if (!api || typeof api.isMaximized !== 'function') return;
    api.isMaximized().then(function (m) {
      if (window.__kairS323Sesion !== _sesion) return; // una carga vieja no pinta encima de la nueva
      _ventanaMaximizada = m === true;
      aplicarPageSize();
    }).catch(function () {
      console.debug('[3.2.3] no se pudo leer el estado de la ventana; se usa el ancho');
    });
  }

  function alRedimensionar() {
    aplicarPageSize();                                     // por ancho: síncrono, al instante
    clearTimeout(_timerResize);
    _timerResize = setTimeout(consultarVentanaMaximizada, 150); // por estado de la ventana
  }

  function getFilteredData() {
    let rows = DATA.slice();
    const f = tState.filters;
    if (f.anio) rows = rows.filter(r => String(r[0]) === f.anio);
    if (f.severidad) rows = rows.filter(r => r[9] === f.severidad);
    if (f.evento) rows = rows.filter(r => r[4] === f.evento);
    if (f.ciudad) rows = rows.filter(r => r[3] === f.ciudad);
    if (tState.search) {
      const s = tState.search.toLowerCase();
      rows = rows.filter(r =>
        r[5].toLowerCase().includes(s) ||
        r[6].toLowerCase().includes(s) ||
        r[7].toLowerCase().includes(s) ||
        r[17].toLowerCase().includes(s)
      );
    }
    if (tState.sort.col >= 0) {
      const c = tState.sort.col;
      const a = tState.sort.asc ? 1 : -1;
      rows.sort((x, y) => {
        const vx = x[c], vy = y[c];
        if (typeof vx === 'number') return (vx - vy) * a;
        return String(vx).localeCompare(String(vy)) * a;
      });
    }
    return rows;
  }

  function escHtml(s) {
    return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  function badgeHtml(col, val) {
    if (col === 4) return `<span class="kair-s323-badge ${val === 'At' ? 'kair-s323-badge-at' : 'kair-s323-badge-ep'}">${val === 'At' ? 'AT' : 'EP'}</span>`;
    if (col === 9) {
      const cls = val === 'Muy leve' ? 'kair-s323-badge-muy-leve' : val === 'Alta inmediata' ? 'kair-s323-badge-alta' : val === 'Leve' ? 'kair-s323-badge-leve' : val === 'Severo' ? 'kair-s323-badge-severo' : 'kair-s323-badge-ep-sev';
      return `<span class="kair-s323-badge ${cls}">${val}</span>`;
    }
    if (col === 10) return `<span class="kair-s323-badge ${val === 'Cerrado' ? 'kair-s323-badge-cerrado' : 'kair-s323-badge-abierto'}">${val}</span>`;
    if (col === 8) {
      if (!val) return '<span class="kair-s323-badge kair-s323-badge-ep-sev">N/A</span>';
      return `<span class="kair-s323-badge ${val === 'Deportivo' ? 'kair-s323-badge-deportivo' : 'kair-s323-badge-laboral'}">${val}</span>`;
    }
    if (col === 11) return `<span class="kair-s323-badge ${val === 'SI' ? 'kair-s323-badge-severo' : 'kair-s323-badge-cerrado'}">${val}</span>`;
    return escHtml(String(val));
  }

  function renderTableHead() {
    const el = document.getElementById('kTableHead');
    if (!el) return;
    let html = '<tr>';
    COLUMNS.forEach((col, i) => {
      const sorted = tState.sort.col === i;
      const arrow = sorted ? (tState.sort.asc ? '▲' : '▼') : '⇅';
      html += `<th class="${sorted ? 'sorted' : ''}" data-col="${i}">${col.label}<span class="k-sort-icon">${arrow}</span></th>`;
    });
    html += '</tr>';
    el.innerHTML = html;
    el.querySelectorAll('th').forEach(th => {
      th.addEventListener('click', () => {
        const c = parseInt(th.dataset.col);
        if (tState.sort.col === c) tState.sort.asc = !tState.sort.asc;
        else { tState.sort.col = c; tState.sort.asc = true; }
        tState.page = 1;
        renderTable();
      });
    });
  }

  function renderTableBody() {
    const allData = getFilteredData();
    const el = document.getElementById('kTableBody');
    if (!el) return 0;
    const start = (tState.page - 1) * tState.pageSize;
    const page = allData.slice(start, start + tState.pageSize);
    let html = '';
    page.forEach((r, localIdx) => {
      const globalIdx = start + localIdx;
      html += `<tr class="k-clickable-row" data-record-idx="${globalIdx}">`;
      COLUMNS.forEach((col, i) => {
        const badgeCols = [4, 8, 9, 10, 11];
        html += `<td>${badgeCols.includes(i) ? badgeHtml(i, r[i]) : escHtml(String(r[i]))}</td>`;
      });
      html += '</tr>';
    });
    if (!page.length) html = `<tr><td colspan="19" style="text-align:center;color:var(--k-text-muted);padding:30px;">No se encontraron registros</td></tr>`;
    el.innerHTML = html;

    el.querySelectorAll('.k-clickable-row').forEach(tr => {
      tr.addEventListener('click', () => {
        const idx = parseInt(tr.dataset.recordIdx);
        const filtered = getFilteredData();
        if (filtered[idx]) openRecordModal(filtered[idx]);
      });
    });

    return allData.length;
  }

  function renderPagination(total) {
    const el = document.getElementById('kPagination');
    if (!el) return;
    const pages = Math.ceil(total / tState.pageSize) || 1;
    const start = (tState.page - 1) * tState.pageSize + 1;
    const end = Math.min(tState.page * tState.pageSize, total);
    let html = `<span>Mostrando ${total ? start : 0}–${end} de ${total} registros</span>`;
    html += '<div class="k-page-btns">';
    html += `<button class="k-page-btn" data-p="prev" ${tState.page <= 1 ? 'disabled' : ''}>‹ Anterior</button>`;
    const maxShow = 7;
    let pStart = Math.max(1, tState.page - 3);
    let pEnd = Math.min(pages, pStart + maxShow - 1);
    pStart = Math.max(1, pEnd - maxShow + 1);
    for (let p = pStart; p <= pEnd; p++) {
      html += `<button class="k-page-btn ${p === tState.page ? 'active' : ''}" data-p="${p}">${p}</button>`;
    }
    html += `<button class="k-page-btn" data-p="next" ${tState.page >= pages ? 'disabled' : ''}>Siguiente ›</button>`;
    html += '</div>';
    el.innerHTML = html;
    el.querySelectorAll('.k-page-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const v = btn.dataset.p;
        if (v === 'prev') tState.page = Math.max(1, tState.page - 1);
        else if (v === 'next') tState.page = Math.min(pages, tState.page + 1);
        else tState.page = parseInt(v);
        renderTable();
      });
    });
  }

  function renderTable() {
    renderTableHead();
    const total = renderTableBody();
    renderPagination(total);
  }

  function populateTableFilters() {
    const ids = ['kFilterAnio','kFilterSeveridad','kFilterEvento','kFilterCiudad'];
    ids.forEach(id => {
      const el = document.getElementById(id);
      if (el) while (el.options.length > 1) el.remove(1);
    });

    const anios = [...new Set(DATA.map(r => r[0]))].sort();
    const selAnio = document.getElementById('kFilterAnio');
    if (selAnio) anios.forEach(a => { const o = document.createElement('option'); o.value = a; o.textContent = a; selAnio.appendChild(o); });

    const sevs = [...new Set(DATA.map(r => r[9]))].sort();
    const selSev = document.getElementById('kFilterSeveridad');
    if (selSev) sevs.forEach(s => { const o = document.createElement('option'); o.value = s; o.textContent = s; selSev.appendChild(o); });

    const evts = [...new Set(DATA.map(r => r[4]))].sort();
    const selEvt = document.getElementById('kFilterEvento');
    if (selEvt) evts.forEach(e => { const o = document.createElement('option'); o.value = e; o.textContent = e === 'At' ? 'Accidente de Trabajo' : 'Enfermedad Laboral'; selEvt.appendChild(o); });

    const ciuds = [...new Set(DATA.map(r => r[3]))].sort();
    const selCiu = document.getElementById('kFilterCiudad');
    if (selCiu) ciuds.forEach(c => { const o = document.createElement('option'); o.value = c; o.textContent = c; selCiu.appendChild(o); });
  }

  function bindTableEvents() {
    const si = document.getElementById('kSearchInput');
    if (si) si.addEventListener('input', e => { tState.search = e.target.value; tState.page = 1; renderTable(); });
    const fa = document.getElementById('kFilterAnio');
    if (fa) fa.addEventListener('change', e => { tState.filters.anio = e.target.value; tState.page = 1; renderTable(); });
    const fs = document.getElementById('kFilterSeveridad');
    if (fs) fs.addEventListener('change', e => { tState.filters.severidad = e.target.value; tState.page = 1; renderTable(); });
    const fe = document.getElementById('kFilterEvento');
    if (fe) fe.addEventListener('change', e => { tState.filters.evento = e.target.value; tState.page = 1; renderTable(); });
    const fc = document.getElementById('kFilterCiudad');
    if (fc) fc.addEventListener('change', e => { tState.filters.ciudad = e.target.value; tState.page = 1; renderTable(); });
  }

  /* ==========================================================
     TAB BADGES
     ========================================================== */
  function updateTabBadges() {
    const count = DATA.length;
    const b1 = document.getElementById('kTabBadgeDatos');
    const b2 = document.getElementById('kTabBadgeTablero');
    if (b1) b1.textContent = count;
    if (b2) b2.textContent = count;
  }

  /* ==========================================================
     MODAL DE DETALLE
     ========================================================== */
  function openRecordModal(record) {
    const backdrop = document.getElementById('kModalBackdrop');
    const grid = document.getElementById('kModalGrid');
    if (!backdrop || !grid) return;

    const fields = [
      { label: 'Año', value: record[0], full: false },
      { label: 'Fecha', value: record[1], full: false },
      { label: 'Mes', value: record[2], full: false },
      { label: 'Ciudad', value: record[3], full: false },
      { label: 'Tipo de Evento', value: record[4] === 'At' ? 'Accidente de Trabajo (AT)' : record[4] === 'Ep' ? 'Enfermedad Laboral (EP)' : record[4], full: false },
      { label: 'Nombre Completo', value: record[5], full: false },
      { label: 'Identificación', value: record[6], full: false },
      { label: 'Cargo', value: record[7], full: false },
      { label: 'Clasificación Evento', value: record[8] || 'N/A', full: false },
      { label: 'Severidad', value: record[9], full: false },
      { label: 'Estado', value: record[10], full: false },
      { label: 'Mortal', value: record[11], full: false },
      { label: 'Parte Afectada', value: record[12], full: false },
      { label: 'Mecanismo', value: record[13], full: true },
      { label: 'Lugar del Evento', value: record[14], full: false },
      { label: 'Agente Causante', value: record[15], full: true },
      { label: 'Tipo de Lesión', value: record[16], full: false },
      { label: 'Descripción del Evento', value: record[17], full: true },
      { label: 'Días IT', value: record[18], full: false },
    ];

    grid.innerHTML = fields.map(f => `
      <div class="kair-s323-modal-field ${f.full ? 'full-width' : ''}">
        <div class="kair-s323-modal-field-label">${escHtml(f.label)}</div>
        <div class="kair-s323-modal-field-value">${escHtml(String(f.value || '—'))}</div>
      </div>
    `).join('');

    const title = document.getElementById('kModalTitle');
    if (title) title.textContent = `${record[5]} — ${record[1]}`;
    backdrop.style.display = 'flex';
  }

  function closeModal() {
    const backdrop = document.getElementById('kModalBackdrop');
    if (backdrop) backdrop.style.display = 'none';
  }

  function bindModal() {
    const closeBtn = document.getElementById('kModalClose');
    if (closeBtn) closeBtn.addEventListener('click', closeModal);
    const backdrop = document.getElementById('kModalBackdrop');
    if (backdrop) backdrop.addEventListener('click', e => { if (e.target === backdrop) closeModal(); });
  }

  /* ==========================================================
     EXPORTAR CSV
     ========================================================== */
  function exportCsv() {
    const exportData = getFilteredData();
    if (!exportData.length) return;
    const header = COLUMNS.map(c => `"${c.label}"`).join(',');
    const rows = exportData.map(r =>
      r.map(v => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`).join(',')
    );
    const csv = [header, ...rows].join('\r\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `registro-estadistico-${(moduleState.companyName || 'empresa').replace(/\s+/g, '-')}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /* ==========================================================
     DASHBOARD ESTADÍSTICO
     ========================================================== */
  let dashCharts = [];

  function getDashFilters() {
    return {
      desde: parseInt(document.getElementById('kDashDesde').value) || 0,
      hasta: parseInt(document.getElementById('kDashHasta').value) || 9999,
      ciudad: document.getElementById('kDashCiudad').value,
      tipoEvento: document.getElementById('kDashTipoEvento').value,
      severidad: document.getElementById('kDashSeveridad').value,
    };
  }

  function filterData(df) {
    return DATA.filter(r => {
      if (r[0] < df.desde || r[0] > df.hasta) return false;
      if (df.ciudad !== 'Todos' && r[3] !== df.ciudad) return false;
      if (df.tipoEvento !== 'Todos' && r[4] !== df.tipoEvento) return false;
      if (df.severidad !== 'Todos' && r[9] !== df.severidad) return false;
      return true;
    });
  }

  function populateDashFilters() {
    if (!DATA.length) return;
    const anios = [...new Set(DATA.map(r => r[0]))].sort();

    const selD = document.getElementById('kDashDesde');
    const selH = document.getElementById('kDashHasta');
    if (selD) {
      while (selD.options.length) selD.remove(0);
      anios.forEach(a => { const o = document.createElement('option'); o.value = a; o.textContent = a; selD.appendChild(o); });
      selD.value = anios[0];
    }
    if (selH) {
      while (selH.options.length) selH.remove(0);
      anios.forEach(a => { const o = document.createElement('option'); o.value = a; o.textContent = a; selH.appendChild(o); });
      selH.value = anios[anios.length - 1];
    }

    const ciuds = [...new Set(DATA.map(r => r[3]))].sort();
    const selC = document.getElementById('kDashCiudad');
    if (selC) {
      while (selC.options.length > 1) selC.remove(1);
      ciuds.forEach(c => { const o = document.createElement('option'); o.value = c; o.textContent = c; selC.appendChild(o); });
    }

    const periodText = document.getElementById('kPeriodText');
    if (periodText && anios.length) periodText.textContent = `${anios[0]} – ${anios[anios.length - 1]}`;
  }

  function bindDashEvents() {
    ['kDashDesde','kDashHasta','kDashCiudad','kDashTipoEvento','kDashSeveridad'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', renderDashboard);
    });
    const clearBtn = document.getElementById('kBtnClearFilters');
    if (clearBtn) clearBtn.addEventListener('click', () => {
      const anios = [...new Set(DATA.map(r => r[0]))].sort();
      const selD = document.getElementById('kDashDesde');
      const selH = document.getElementById('kDashHasta');
      if (selD && anios.length) selD.value = anios[0];
      if (selH && anios.length) selH.value = anios[anios.length - 1];
      const sc = document.getElementById('kDashCiudad');
      const se = document.getElementById('kDashTipoEvento');
      const ss = document.getElementById('kDashSeveridad');
      if (sc) sc.value = 'Todos';
      if (se) se.value = 'Todos';
      if (ss) ss.value = 'Todos';
      renderDashboard();
    });
  }

    // 📦 1241 — El editor de la base SG-SST (emergente: solo aparece
    // cuando el owner lo abre).
    const baseToggle = document.getElementById('kSgsstBaseToggle');
    if (baseToggle) baseToggle.addEventListener('click', function () { _alternarBaseSgsst(); });
    const baseGuardar = document.getElementById('kSgsstBaseGuardar');
    if (baseGuardar) baseGuardar.addEventListener('click', _aplicarBaseSgsst);
    const baseCancelar = document.getElementById('kSgsstBaseCancelar');
    if (baseCancelar) baseCancelar.addEventListener('click', function () { _alternarBaseSgsst(false); });

  function destroyCharts() {
    dashCharts.forEach(c => { try { c.destroy(); } catch (e) { /* ignore */ } });
    dashCharts = [];
  }

  function countBy(data, idx) {
    const m = {};
    data.forEach(r => { const k = r[idx] || 'Sin clasificar'; m[k] = (m[k] || 0) + 1; });
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }

  function getPrevPeriod(df) {
    const span = df.hasta - df.desde + 1;
    return { desde: df.desde - span, hasta: df.hasta - span, ciudad: df.ciudad, tipoEvento: df.tipoEvento, severidad: df.severidad };
  }

  /**
   * 📦 1241 · LAS KPI COMO LAS DE GESTIÓN HUMANA (cards v2).
   * La card es una EXTERNA de tono suave que envuelve a la INTERNA (la
   * superficie clara): rótulo, cifra, CHIP (que dice lo que importa del dato)
   * y CURVA (la evolución de esa cifra, año por año). El tono lo pone el
   * DATO (el chip y la curva), no la tarjeta.
   */
  function renderKPIs(data, df) {
    const prevData = filterData(getPrevPeriod(df));
    const total = data.length;
    const atCount = data.filter(r => r[4] === 'At').length;
    const epCount = data.filter(r => r[4] === 'Ep').length;
    const severos = data.filter(r => r[9] === 'Severo' || r[11] === 'SI').length;
    const cerrados = data.filter(r => r[10] === 'Cerrado').length;
    const abiertos = data.filter(r => r[10] === 'Abierto').length;
    const atLab = data.filter(r => r[4] === 'At' && r[8] === 'Propios del trabajo').length;
    const atDep = data.filter(r => r[4] === 'At' && r[8] === 'Deportivo').length;
    // 📦1241 — Los meses con registro se cuentan AÑO-MES (no por nombre de mes).
    const periodosConDatos = new Set(data.map(r => String(r[0]) + '-' + String(r[2])));
    const tasaXmes = periodosConDatos.size > 0 ? (total / periodosConDatos.size).toFixed(1) : 0;
    const prevAt = prevData.filter(r => r[4] === 'At').length;
    const prevEp = prevData.filter(r => r[4] === 'Ep').length;

    // La curva de cada KPI: su evolución por año.
    const serieTotal = _serieAnual(data, null);
    const serieAt = _serieAnual(data, r => r[4] === 'At');
    const serieEp = _serieAnual(data, r => r[4] === 'Ep');
    const serieSeveros = _serieAnual(data, r => r[9] === 'Severo' || r[11] === 'SI');
    const serieCerrados = _serieAnual(data, r => r[10] === 'Cerrado');
    const serieAbiertos = _serieAnual(data, r => r[10] === 'Abierto');
    const serieLaboral = _serieAnual(data, r => r[4] === 'At' && r[8] === 'Propios del trabajo');
    const serieTasa = _serieTasaAnual(data);

    const tendenciaTotal = _chipTendencia(total, prevData.length);
    const tendenciaAt = _chipTendencia(atCount, prevAt);
    const tendenciaEp = _chipTendencia(epCount, prevEp);

    const kpis = [
      { id: 'total', label: 'Total Eventos', value: total, tone: tendenciaTotal.tone, chip: tendenciaTotal.texto, sub: 'eventos registrados en el periodo', serie: serieTotal },
      { id: 'at', label: 'Accidentes de Trabajo', value: atCount, tone: tendenciaAt.tone, chip: tendenciaAt.texto, sub: ((atCount / total) * 100 || 0).toFixed(1) + '% del total · AT del periodo', serie: serieAt },
      { id: 'el', label: 'Enfermedades Laborales', value: epCount, tone: tendenciaEp.tone, chip: tendenciaEp.texto, sub: ((epCount / total) * 100 || 0).toFixed(1) + '% del total · EL del periodo', serie: serieEp },
      { id: 'severos', label: 'Severos / Mortales', value: severos, tone: severos > 0 ? 'danger' : 'success', chip: severos > 0 ? 'requiere atención' : 'sin casos severos', sub: 'eventos graves o fatales registrados', serie: serieSeveros },
      { id: 'cerrados', label: 'Casos Cerrados', value: cerrados, tone: 'success', chip: ((cerrados / total) * 100 || 0).toFixed(1) + '% de cierre', sub: 'casos ya cerrados', serie: serieCerrados },
      { id: 'abiertos', label: 'Casos Abiertos', value: abiertos, tone: abiertos > 0 ? 'warning' : 'success', chip: abiertos > 0 ? abiertos + ' pendiente(s)' : 'todos cerrados', sub: 'casos sin cerrar', serie: serieAbiertos },
      { id: 'tasa', label: 'Tasa por Mes', value: tasaXmes, tone: 'primary', chip: periodosConDatos.size + ' meses con registro', sub: 'eventos promedio por mes', serie: serieTasa },
      { id: 'tipos', label: 'Laboral vs Deportivo', value: atLab + ' / ' + atDep, tone: 'info', chip: ((atLab / (atLab + atDep || 1)) * 100).toFixed(0) + '% laboral', sub: 'accidentes de trabajo por tipo', serie: serieLaboral }
    ];

    // 📦1242 — La curva de cada KPI tiene su PROPIO tono (la identidad
    // de la card, como en Gestión Humana); el del CHIP lo pone el DATO
    // (la tendencia). Así una card sin comparación no queda muerta.
    const CURVA_KPI = {
      total: 'primary', at: 'info', el: 'purple', severos: 'danger',
      cerrados: 'success', abiertos: 'warning', tasa: 'primary', tipos: 'info'
    };

    const grid = document.getElementById('kKpiGrid');
    if (grid) grid.innerHTML = kpis.map(k => `
      <article class="kair-s323-metric kair-s323-metric--${k.tone} kair-s323-metric--curva-${CURVA_KPI[k.id] || 'primary'}">
        <div class="kair-s323-metric__inner">
          <span class="kair-s323-metric__label">${k.label}</span>
          <div class="kair-s323-metric__top">
            <span class="kair-s323-metric__value">${k.value}</span>
            <span class="kair-s323-metric__chip">${k.chip}</span>
          </div>
          <p class="kair-s323-metric__sub">${k.sub}</p>
          <div class="kair-s323-metric__spark">${_spark(k.serie, k.id)}</div>
        </div>
      </article>
    `).join('');
  }

  /** 📦 1241 — La serie de un KPI por año (es la curva de la card v2). */
  function _serieAnual(data, filtro) {
    const anios = [...new Set(data.map(r => r[0]))].sort((a, b) => a - b);
    return anios.map(a => data.filter(r => r[0] === a && (!filtro || filtro(r))).length);
  }

  /** 📦 1241 — La tasa por mes de cada año (eventos ÷ meses con registro). */
  function _serieTasaAnual(data) {
    const anios = [...new Set(data.map(r => r[0]))].sort((a, b) => a - b);
    return anios.map(a => {
      const delAnio = data.filter(r => r[0] === a);
      if (!delAnio.length) return 0;
      const meses = new Set(delAnio.map(r => String(r[2])));
      return Math.round((delAnio.length / meses.size) * 10) / 10;
    });
  }

  /** 📦 1241 — El chip de la tendencia: el tono lo pone el DATO. */
  function _chipTendencia(curr, prev) {
    if (!prev) return { texto: 'sin periodo anterior', tone: 'slate' };
    const diff = ((curr - prev) / prev) * 100;
    if (Math.abs(diff) < 0.05) return { texto: 'igual que el anterior', tone: 'slate' };
    return diff > 0
      ? { texto: '▲ ' + diff.toFixed(1) + '% vs anterior', tone: 'danger' }
      : { texto: '▼ ' + Math.abs(diff).toFixed(1) + '% vs anterior', tone: 'success' };
  }

  /**
   * 📦 1241 — LA CURVA de la card v2. SVG nativo (design_system 5.8): el
   * viewBox es fijo (200x34) y el CSS pone width:100% + height:auto, así la
   * curva llena el ancho sin deformarse. Sin dato NO hay curva: se dibuja la
   * línea de puntos.
   */
  function _spark(serie, id, alto) {
    const W = 200, H = alto || 34, PADX = 4;
    const PADY = Math.max(2, Math.round(H * 0.147));
    const baseY = H - PADY;
    const vals = (serie || []).map(function (v) {
      const n = Number(v);
      return isFinite(n) && n > 0 ? n : 0;
    });
    const max = vals.length ? Math.max.apply(null, vals) : 0;
    const uid = 'spk-s323-' + String(id || 'k').toLowerCase().replace(/[^a-z0-9]+/g, '-');

    if (!max) {
      return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="kair-s323-metric__spark__svg" aria-hidden="true">' +
        '<line x1="0" y1="' + baseY + '" x2="' + W + '" y2="' + baseY + '" ' +
        'stroke="var(--k-border)" stroke-width="1.5" stroke-dasharray="3 4" />' +
        '</svg>';
    }

    const paso = (W - PADX * 2) / Math.max(vals.length - 1, 1);
    const pts = vals.map(function (v, i) {
      return { x: PADX + i * paso, y: baseY - (v / max) * (baseY - PADY) };
    });

    // Un solo punto: no hay linea que dibujar.
    if (pts.length === 1) {
      return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="kair-s323-metric__spark__svg" aria-hidden="true">' +
        '<circle class="kair-s323-metric__spark__dot" cx="' + pts[0].x.toFixed(1) + '" cy="' + pts[0].y.toFixed(1) + '" r="2.5" fill="currentColor" />' +
        '</svg>';
    }

    let d = 'M ' + pts[0].x.toFixed(1) + ' ' + pts[0].y.toFixed(1);
    for (let j = 1; j < pts.length - 1; j++) {
      const mx = ((pts[j].x + pts[j + 1].x) / 2).toFixed(1);
      const my = ((pts[j].y + pts[j + 1].y) / 2).toFixed(1);
      d += ' Q ' + pts[j].x.toFixed(1) + ' ' + pts[j].y.toFixed(1) + ' ' + mx + ' ' + my;
    }
    const pen = pts[pts.length - 2];
    const last = pts[pts.length - 1];
    d += ' Q ' + pen.x.toFixed(1) + ' ' + pen.y.toFixed(1) + ' ' + last.x.toFixed(1) + ' ' + last.y.toFixed(1);
    const area = d + ' L ' + last.x.toFixed(1) + ' ' + baseY + ' L ' + pts[0].x.toFixed(1) + ' ' + baseY + ' Z';
    const rHalo = Math.max(3, H * 0.176);
    const rDot = Math.max(2, H * 0.094);

    return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="kair-s323-metric__spark__svg" aria-hidden="true">' +
      '<defs><linearGradient id="' + uid + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="currentColor" stop-opacity="0.22" />' +
      '<stop offset="100%" stop-color="currentColor" stop-opacity="0" />' +
      '</linearGradient></defs>' +
      '<path class="kair-s323-metric__spark__area" d="' + area + '" fill="url(#' + uid + ')" />' +
      '<path class="kair-s323-metric__spark__line" d="' + d + '" fill="none" stroke="currentColor" stroke-width="2" ' +
      'stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" />' +
      '<line class="kair-s323-metric__spark__guide" x1="' + last.x.toFixed(1) + '" y1="0" x2="' + last.x.toFixed(1) + '" y2="' + last.y.toFixed(1) + '" ' +
      'stroke="currentColor" stroke-width="1" stroke-dasharray="2 3" opacity="0.35" />' +
      '<circle class="kair-s323-metric__spark__halo" cx="' + last.x.toFixed(1) + '" cy="' + last.y.toFixed(1) + '" r="' + rHalo.toFixed(1) + '" ' +
      'fill="currentColor" opacity="0.16" />' +
      '<circle class="kair-s323-metric__spark__dot" cx="' + last.x.toFixed(1) + '" cy="' + last.y.toFixed(1) + '" r="' + rDot.toFixed(1) + '" ' +
      'fill="currentColor" />' +
      '</svg>';
  }

  /* ==========================================================
     📦 1241 — LA BASE DE LOS ÍNDICES SG-SST
     Los índices (IFA, IG, Proporción de Accidentabilidad) NO se calculan
     solos: se calculan sobre una BASE (cuántos trabajadores expone la
     empresa y cuántas horas trabajaron). Esa base estaba fija en el código
     (200 trabajadores × 1.000 H-H/año) y NUNCA se mostraba: el owner
     podía llevar a una auditoría un índice construido sobre una base
     inventada. Ahora la base se VE, y el owner la ajusta con el dato real
     (queda guardada en este equipo).
     ========================================================== */
  const BASE_SGSST_KEY = 'kair.s323.baseSgsst';
  const BASE_SGSST_DEFECTO = { trabajadores: 200, horasPorTrabajador: 1920 };

  function _leerBaseSgsst() {
    let guardada = null;
    try { guardada = JSON.parse(localStorage.getItem(BASE_SGSST_KEY) || 'null'); } catch (e) { guardada = null; }
    const b = (guardada && typeof guardada === 'object') ? guardada : {};
    const t = parseInt(b.trabajadores, 10);
    const h = parseInt(b.horasPorTrabajador, 10);
    return {
      trabajadores: (!t || t <= 0) ? BASE_SGSST_DEFECTO.trabajadores : t,
      horasPorTrabajador: (!h || h <= 0) ? BASE_SGSST_DEFECTO.horasPorTrabajador : h,
      ajustada: !!(guardada && guardada.ajustada === true)
    };
  }

  function _guardarBaseSgsst(trabajadores, horasPorTrabajador) {
    const t = parseInt(trabajadores, 10);
    const h = parseInt(horasPorTrabajador, 10);
    if (!t || t <= 0 || !h || h <= 0) return false;
    try {
      localStorage.setItem(BASE_SGSST_KEY, JSON.stringify({
        trabajadores: t, horasPorTrabajador: h, ajustada: true
      }));
    } catch (e) { return false; }
    return true;
  }

  /** Números con separador de miles (es-CO) sin depender del Intl del equipo. */
  function _miles(n) {
    const txt = String(n);
    const neg = txt.charAt(0) === '-';
    const p = (neg ? txt.slice(1) : txt).split('.');
    const ent = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    const dec = p.length > 1 ? '.' + p[1] : '';
    return (neg ? '-' : '') + ent + dec;
  }

  /**
   * 📦 1241 — LOS ÍNDICES SG-SST, con la base a la vista.
   *
   * Lo que estaba mal (medido contra el código):
   * · Las HORAS TRABAJADAS se inventaban: 200.000 H-H por año (1.000 H-H por
   *   trabajador) cuando la jornada de referencia de un trabajador de tiempo
   *   completo son 1.920 H-H/año (48 h/semana —el máximo legal del art. 161
   *   del CST— por 40 semanas). La jornada es una REFERENCIA: se muestra y
   *   se puede ajustar con el dato real.
   * · Los TRABAJADORES EXPUESTOS eran 200, en el código, sin decírselo a nadie.
   * · Los DÍAS PERDIDOS se deducían de la severidad (Alta=1, Leve=3,
   *   Severo=15) cuando el archivo trae la columna real "Días IT" (índice 18).
   *
   * Ahora: los días perdidos salen de "Días IT"; si el archivo no los trae, el
   * IG dice "sin dato" (no se inventan); y la base se VE y se puede ajustar
   * con el dato real del owner.
   */
  function renderSGSST(data, df) {
    const atRecords = data.filter(r => r[4] === 'At');
    const numAT = atRecords.length;
    const base = _leerBaseSgsst();

    // Los años del periodo: los que TIENEN registros (no los del filtro).
    const aniosConDatos = new Set(data.map(r => r[0]));
    const numYears = aniosConDatos.size;
    const totalHoras = base.trabajadores * base.horasPorTrabajador * numYears;

    // 📦1241 — Los días perdidos salen de la columna "Días IT" (índice 18).
    let totalDiasPerdidos = 0;
    let atConDias = 0;
    atRecords.forEach(r => {
      const crudo = String(r[18] === null || r[18] === undefined ? '' : r[18]).replace(',', '.');
      const n = parseFloat(crudo);
      if (!isNaN(n) && n > 0) { totalDiasPerdidos += n; atConDias++; }
    });
    const hayDiasIT = atConDias > 0;

    const hayPeriodo = numYears > 0 && totalHoras > 0;
    const ifa = hayPeriodo ? (numAT / totalHoras) * 1000000 : 0;
    const ig = (hayPeriodo && hayDiasIT) ? (totalDiasPerdidos / totalHoras) * 1000000 : null;
    const expuestos = base.trabajadores * numYears;
    const pa = expuestos > 0 ? (numAT / expuestos) * 100 : 0;

    const ifaS = !hayPeriodo ? 'neutral' : (ifa < 5 ? 'green' : ifa < 15 ? 'yellow' : 'red');
    const igS = ig === null ? 'neutral' : (ig < 50 ? 'green' : ig < 200 ? 'yellow' : 'red');
    const paS = !hayPeriodo ? 'neutral' : (pa < 3 ? 'green' : pa < 8 ? 'yellow' : 'red');
    const lbl = { green: 'Aceptable', yellow: 'Moderado', red: 'Crítico', neutral: 'Sin base' };
    // 📦1242 — El estado del índice vive en el CHIP de la card (el tono lo
    // pone el dato, no la tarjeta): verde/ámbar/rojo del módulo.
    const TONO_SGSST = { green: 'success', yellow: 'warning', red: 'danger', neutral: 'slate' };

    const el = document.getElementById('kSgsstGrid');
    if (el) el.innerHTML = [
      { label: 'Índice de Frecuencia de Accidentes (IFA)', val: hayPeriodo ? ifa.toFixed(2) : '—', formula: '(No. AT ÷ Horas trabajadas) × 1.000.000', s: ifaS },
      { label: 'Índice de Gravedad (IG)', val: ig === null ? '—' : ig.toFixed(2), formula: hayDiasIT ? '(Días perdidos ÷ Horas trabajadas) × 1.000.000' : 'El archivo no trae días de incapacidad (Días IT)', s: igS },
      { label: 'Proporción de Accidentabilidad', val: hayPeriodo ? pa.toFixed(2) + '%' : '—', formula: '(No. AT ÷ Total trabajadores expuestos) × 100', s: paS },
    ].map(i => `
      <article class="kair-s323-metric kair-s323-metric--lg kair-s323-metric--${TONO_SGSST[i.s]}">
        <div class="kair-s323-metric__inner">
          <span class="kair-s323-metric__label">${i.label}</span>
          <div class="kair-s323-metric__top">
            <span class="kair-s323-metric__value">${i.val}</span>
            <span class="kair-s323-metric__chip">${lbl[i.s]}</span>
          </div>
          <p class="kair-s323-metric__sub">${i.formula}</p>
        </div>
      </article>
    `).join('');

    _pintarBaseSgsst({
      base: base,
      numYears: numYears,
      totalHoras: totalHoras,
      numAT: numAT,
      dias: totalDiasPerdidos,
      atConDias: atConDias
    });
  }

  /**
   * 📦 1241 — La base se VE. Es lo que separa un índice MEDIDO de uno
   * inventado: el owner (o el auditor) tiene que poder leer de dónde salen
   * las horas trabajadas y cuántos trabajadores están expuestos.
   */
  function _pintarBaseSgsst(info) {
    const el = document.getElementById('kSgsstBaseText');
    if (!el) return;
    const b = info.base;
    const anios = info.numYears;
    let txt = 'Base de cálculo: ' + b.trabajadores + ' trabajadores × ' +
      _miles(b.horasPorTrabajador) + ' H-H/año × ' + anios +
      (anios === 1 ? ' año con registro' : ' años con registro') + ' = ' +
      _miles(info.totalHoras) + ' H-H trabajadas.';
    if (info.atConDias > 0) {
      txt += ' Días perdidos: ' + _miles(info.dias) + ' (columna Días IT de ' + info.atConDias + ' AT).';
    } else {
      txt += ' El archivo no trae días de incapacidad (Días IT): el IG no se puede calcular.';
    }
    txt += b.ajustada
      ? ' Base ajustada por el owner.'
      : ' Base estimada: ajustá el número de trabajadores si conocés el dato real.';
    el.textContent = txt;
  }

  /**
   * 📦 1241 — El editor de la base es EMERGENTE (aparece solo cuando el
   * owner lo abre), no una sección permanente: así no ocupa espacio cuando
   * nadie lo necesita.
   */
  function _alternarBaseSgsst(abrir) {
    const editor = document.getElementById('kSgsstBaseEditor');
    const btn = document.getElementById('kSgsstBaseToggle');
    if (!editor) return;
    const base = _leerBaseSgsst();
    const t = document.getElementById('kSgsstTrabajadores');
    const h = document.getElementById('kSgsstHoras');
    const abrirAhora = (typeof abrir === 'boolean') ? abrir : !editor.classList.contains('is-open');
    if (abrirAhora) {
      if (t) t.value = base.trabajadores;
      if (h) h.value = base.horasPorTrabajador;
    }
    editor.classList.toggle('is-open', abrirAhora);
    if (btn) btn.textContent = abrirAhora ? 'Cerrar' : 'Ajustar base';
    if (abrirAhora && t) t.focus();
  }

  function _aplicarBaseSgsst() {
    const t = document.getElementById('kSgsstTrabajadores');
    const h = document.getElementById('kSgsstHoras');
    const ok = _guardarBaseSgsst(t ? t.value : 0, h ? h.value : 0);
    if (!ok) {
      console.warn('[3.2.3] La base no se guardó: los dos números deben ser mayores que cero.');
      return;
    }
    _alternarBaseSgsst(false);
    renderDashboard();
  }

  /**
   * 📦 1241 — EL PANEL DE ALERTAS.
   *
   * Lo que estaba mal (medido contra el código):
   * · El promedio mensual era "data.length / 12", como si TODO el historial
   *   fuera de un solo año. Con 8 años de datos el umbral (promedio × 1,8)
   *   quedaba en 11,6 eventos y el pico real (3 eventos en un mes) NUNCA se
   *   resaltaba. Ahora el promedio es sobre los MESES CON DATOS (año-mes).
   * · Los años se comparaban en orden de CANTIDAD (no cronológico): el panel
   *   podía decir "aumento significativo... incremento del -58%".
   * · Los emojis (rojo/naranja/amarillo/azul) eran el sistema de iconos: un
   *   panel de alertas usa un ICONO por tipo y el color lo pone la barra
   *   lateral de la card. El naranja además estaba fuera de la paleta
   *   canónica (PROMPT §4): ahora hay TRES niveles con los tokens del tema.
   */
  const _ALERTA_ICONOS = {
    alerta: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>'
  };

  function _iconoAlerta(tipo) {
    return _ALERTA_ICONOS[tipo] || _ALERTA_ICONOS.info;
  }

  function renderAlerts(data) {
    const alerts = [];

    // 📦1241 — El promedio es sobre los MESES CON DATOS (año-mes), no sobre 12.
    const porAnioMes = {};
    data.forEach(r => {
      const k = String(r[0]) + '-' + String(r[2]);
      porAnioMes[k] = (porAnioMes[k] || 0) + 1;
    });
    const mesesConDatos = Object.keys(porAnioMes).length;
    const avgByMonth = mesesConDatos > 0 ? data.length / mesesConDatos : 0;
    Object.keys(porAnioMes).sort().forEach(k => {
      const cnt = porAnioMes[k];
      if (!avgByMonth || cnt < avgByMonth * 1.8) return;
      const partes = k.split('-');
      alerts.push({
        type: 'red', icon: 'alerta',
        title: 'Pico en ' + partes[1] + ' de ' + partes[0],
        desc: 'Se registraron ' + cnt + ' eventos en ' + partes[1] + ' de ' + partes[0] +
          ', por encima del promedio de ' + avgByMonth.toFixed(1) + ' eventos por mes con registro.'
      });
    });

    // 📦1241 — Los años, en ORDEN CRONOLÓGICO (antes era por cantidad).
    const byYear = countBy(data, 0).sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < byYear.length; i++) {
      const prev = byYear[i - 1], curr = byYear[i];
      if (prev[1] > 0 && curr[1] > prev[1] * 1.5) {
        alerts.push({
          type: 'yellow', icon: 'alerta',
          title: 'Aumento significativo en ' + curr[0],
          desc: curr[1] + ' eventos vs ' + prev[1] + ' en ' + prev[0] +
            ', un incremento del ' + (((curr[1] - prev[1]) / prev[1]) * 100).toFixed(0) + '%.'
        });
      }
    }

    const byCity = countBy(data, 3);
    if (byCity.length > 1 && data.length > 0 && (byCity[0][1] / data.length) * 100 > 70) {
      alerts.push({
        type: 'yellow', icon: 'alerta',
        title: 'Concentración en ' + byCity[0][0],
        desc: 'El ' + ((byCity[0][1] / data.length) * 100).toFixed(0) + '% de los eventos ocurrieron en ' + byCity[0][0] + '.'
      });
    }

    countBy(data, 5).filter(p => p[1] >= 3).forEach(([name, cnt]) => {
      alerts.push({
        type: 'red', icon: 'alerta',
        title: 'Trabajador recurrente: ' + name,
        desc: 'Presenta ' + cnt + ' eventos registrados. Se recomienda evaluación de puesto y capacitación.'
      });
    });

    // 📦1241 — Los "2 eventos" se topan: quince nombres uno debajo del otro
    // tapaban los hallazgos que sí importan. Se muestran los cinco
    // primeros y el resto queda resumido en una línea.
    const dosEventos = countBy(data, 5).filter(p => p[1] === 2);
    dosEventos.slice(0, 5).forEach(([name]) => {
      alerts.push({
        type: 'blue', icon: 'info',
        title: '2 eventos: ' + name,
        desc: 'Trabajador con 2 eventos registrados. Monitoreo recomendado.'
      });
    });
    if (dosEventos.length > 5) {
      alerts.push({
        type: 'blue', icon: 'info',
        title: '+' + (dosEventos.length - 5) + ' trabajadores con 2 eventos',
        desc: 'Varios trabajadores registran 2 eventos cada uno: conviene revisar la curva del ausentismo.'
      });
    }

    const byInjury = countBy(data, 12);
    if (byInjury[0] && byInjury[0][1] >= 10) {
      alerts.push({
        type: 'yellow', icon: 'alerta',
        title: 'Parte del cuerpo más afectada',
        desc: '"' + byInjury[0][0] + '" concentra ' + byInjury[0][1] + ' eventos (' +
          ((byInjury[0][1] / data.length) * 100).toFixed(0) + '%).'
      });
    }

    if (!alerts.length) {
      alerts.push({
        type: 'blue', icon: 'info',
        title: 'Sin alertas críticas',
        desc: 'No se detectaron patrones de riesgo significativos en el periodo seleccionado.'
      });
    }

    const el = document.getElementById('kAlertList');
    if (el) el.innerHTML = alerts.map(a => `
      <div class="kair-s323-alert-item kair-s323-alert-${a.type}">
        <span class="k-alert-icon" aria-hidden="true">${_iconoAlerta(a.icon)}</span>
        <div class="k-alert-content">
          <div class="k-alert-title">${a.title}</div>
          <div class="k-alert-desc">${a.desc}</div>
        </div>
      </div>
    `).join('');
  }

  /**
   * 📦 1241/1242 — LAS GRÁFICAS.
   *
   * Lo que estaba mal (medido contra el código):
   * · Los colores de las SERIES estaban escritos a mano (#2057b8, #1bb888,
   *   #e7a224, #da5563...). El módulo sí se remapeaba al tema oscuro, pero
   *   las series no: con el tema oscuro quedaban barras oscuras sobre fondo
   *   oscuro. Ahora el color sale de los tokens de la hoja de estilos.
   * · "Distribución por Severidad" pintaba el ESTADO (índice 10: Cerrado /
   *   Abierto) con el título de severidad: el índice de la severidad es el 9.
   * · El color de cada severidad era POR POSICIÓN; ahora es SEMÁNTICO.
   * · "Distribución Mensual" tenía umbrales ABSOLUTOS (10 y 6): con los datos
   *   reales (pocos eventos por mes) ninguna barra se resaltaba nunca. Ahora
   *   el umbral es RELATIVO al promedio del periodo.
   *
   * 📦 1242 — El lenguaje visual es el de Gestión Humana: la card es PLANA
   * (borde, sin sombra), los donuts llevan la LEYENDA AL LADO (HTML, con los
   * MISMOS colores que la figura) y las barras salen con los ejes y la rejilla
   * del tema.
   */
  /**
   * 📦 1242 — LAS OPCIONES DE LAS BARRAS.
   * La rejilla y los ejes salen de los tokens del módulo (se ven igual de
   * bien en claro y en oscuro) y las barras quedan con las puntas
   * redondeadas. Una función y no un objeto compartido: Chart.js guarda
   * referencias del config y dos gráficas con el MISMO objeto se pisan.
   */
  function _opcionesBarra(horizontal, pal) {
    const ticks = { color: pal.muted };
    const grid = { color: tok('--k-border-light', '#eef0f1') };
    const escalas = horizontal ? {
      x: { beginAtZero: true, grid: grid, border: { display: false }, ticks: Object.assign({ stepSize: 1 }, ticks) },
      y: { grid: { display: false }, border: { display: false }, ticks: ticks }
    } : {
      x: { grid: { display: false }, border: { display: false }, ticks: ticks },
      y: { beginAtZero: true, grid: grid, border: { display: false }, ticks: Object.assign({ stepSize: 1 }, ticks) }
    };
    return {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: escalas
    };
  }

  /**
   * 📦 1242 — LA LEYENDA AL LADO del donut (como el Dashboard de Gestión
   * Humana): el nombre y el valor se leen sin saltar la mirada al gráfico.
   * Los colores son los MISMOS que se pintaron en la figura (salen de los
   * tokens), así que la leyenda nunca se contradice con el gráfico.
   */
  function _pintarLeyenda(id, items) {
    const el = document.getElementById(id);
    if (!el) return;
    el.innerHTML = (items || []).map(function (it) {
      return '<li><span class="k-swatch" style="background:' + it.color + '"></span>' +
        '<span class="k-legend-name">' + escHtml(it.label) + '</span>' +
        '<span class="k-legend-value">' + it.value + '</span></li>';
    }).join('');
  }

  function renderCharts(data) {
    destroyCharts();

    // Los ejes/leyenda/rejilla siguen el tema: salen de los tokens del módulo.
    Chart.defaults.color = tok('--k-text-muted', '#748096');
    Chart.defaults.borderColor = tok('--k-border', 'rgba(20,33,61,0.08)');
    Chart.defaults.font.family = "'DM Sans', system-ui, -apple-system, sans-serif";

    const pal = palette();
    const paletaSerie = [pal.primary, pal.success, pal.warning, pal.info, pal.purple, pal.danger];

    const byYear = countBy(data, 0).sort((a, b) => a[0] - b[0]);
    const avgYear = data.length / Math.max(byYear.length, 1);
    dashCharts.push(new Chart(document.getElementById('kChartByYear'), {
      type: 'bar',
      data: { labels: byYear.map(y => y[0]), datasets: [{ label: 'Eventos', data: byYear.map(y => y[1]), backgroundColor: pal.primary, borderRadius: 6, borderSkipped: false, maxBarThickness: 48 }] },
      options: _opcionesBarra(false, pal),
      plugins: [{ id: 'avgLine', afterDatasetsDraw(chart) {
        const { ctx, chartArea: { left, right }, scales: { y } } = chart;
        const yPos = y.getPixelForValue(avgYear);
        ctx.save(); ctx.setLineDash([6, 4]); ctx.strokeStyle = pal.danger; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(left, yPos); ctx.lineTo(right, yPos); ctx.stroke();
        ctx.fillStyle = pal.danger; ctx.font = '11px DM Sans'; ctx.textAlign = 'right';
        ctx.fillText(`Prom: ${avgYear.toFixed(1)}`, right, yPos - 5); ctx.restore();
      }}]
    }));

    // 📦1241 — La severidad es el índice 9 (el 10 es "Estado": Cerrado/Abierto).
    // 📦1242 — El donut lleva la leyenda AL LADO (HTML), no la de Chart.js.
    const bySev = countBy(data, 9);
    const coloresSev = bySev.map(s => colorSeveridad(s[0], pal));
    dashCharts.push(new Chart(document.getElementById('kChartSeveridad'), {
      type: 'doughnut',
      data: { labels: bySev.map(s => s[0]), datasets: [{ data: bySev.map(s => s[1]), backgroundColor: coloresSev, borderWidth: 0, hoverOffset: 6 }] },
      options: {
        responsive: true, maintainAspectRatio: false, cutout: '62%',
        plugins: { legend: { display: false } }
      }
    }));
    _pintarLeyenda('kChartSeveridadLegend', bySev.map((s, i) => ({ label: s[0], value: s[1], color: coloresSev[i] })));

    // 📦1241 — El umbral es RELATIVO: en rojo el mes que llega a 1,5× el
    // promedio, en ámbar el que lo supera. Con umbrales absolutos (10 y 6)
    // ninguna barra se resaltaba nunca con los datos reales.
    const monthCounts = MONTHS.map(m => data.filter(r => r[2] === m).length);
    const avgMes = data.length / 12;
    const coloresMes = monthCounts.map(c => {
      if (!avgMes || c <= 0) return pal.primary;
      if (c >= avgMes * 1.5) return pal.danger;
      if (c > avgMes) return pal.warning;
      return pal.primary;
    });
    dashCharts.push(new Chart(document.getElementById('kChartMensual'), {
      type: 'bar',
      data: { labels: MONTH_SHORT, datasets: [{ label: 'Eventos', data: monthCounts, backgroundColor: coloresMes, borderRadius: 6, borderSkipped: false, maxBarThickness: 48 }] },
      options: _opcionesBarra(false, pal)
    }));
    const nota = document.getElementById('kChartMensualNote');
    if (nota) {
      nota.textContent = avgMes > 0
        ? 'En rojo los meses con 1,5× el promedio (' + avgMes.toFixed(1) + ' eventos/mes) y en ámbar los que lo superan.'
        : 'Sin eventos en el periodo seleccionado.';
    }

    const byParte = countBy(data, 12).slice(0, 8);
    dashCharts.push(new Chart(document.getElementById('kChartParteCuerpo'), {
      type: 'bar',
      data: { labels: byParte.map(p => p[0]), datasets: [{ label: 'Eventos', data: byParte.map(p => p[1]), backgroundColor: pal.info, borderRadius: 6, borderSkipped: false, maxBarThickness: 28 }] },
      options: _opcionesBarra(true, pal)
    }));

    const byMec = countBy(data, 13);
    dashCharts.push(new Chart(document.getElementById('kChartMecanismo'), {
      type: 'bar',
      data: { labels: byMec.map(m => m[0].length > 35 ? m[0].substring(0, 35) + '…' : m[0]), datasets: [{ label: 'Eventos', data: byMec.map(m => m[1]), backgroundColor: pal.success, borderRadius: 6, borderSkipped: false, maxBarThickness: 28 }] },
      options: _opcionesBarra(true, pal)
    }));

    const byLugar = countBy(data, 14);
    dashCharts.push(new Chart(document.getElementById('kChartLugar'), {
      type: 'bar',
      data: { labels: byLugar.map(l => l[0]), datasets: [{ label: 'Eventos', data: byLugar.map(l => l[1]), backgroundColor: pal.purple, borderRadius: 6, borderSkipped: false, maxBarThickness: 28 }] },
      options: _opcionesBarra(true, pal)
    }));

    const years = [...new Set(data.map(r => r[0]))].sort();
    dashCharts.push(new Chart(document.getElementById('kChartTipoAnio'), {
      type: 'bar',
      data: { labels: years, datasets: [
        { label: 'Deportivo', data: years.map(y => data.filter(r => r[0] === y && r[8] === 'Deportivo').length), backgroundColor: pal.warning, borderRadius: 6, borderSkipped: false, maxBarThickness: 48 },
        { label: 'Propios del trabajo', data: years.map(y => data.filter(r => r[0] === y && r[8] === 'Propios del trabajo').length), backgroundColor: pal.primary, borderRadius: 6, borderSkipped: false, maxBarThickness: 48 },
      ]},
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 8, padding: 14, color: pal.muted, font: { size: 11 } } } },
        scales: {
          x: { stacked: true, grid: { display: false }, border: { display: false }, ticks: { color: pal.muted } },
          y: { stacked: true, beginAtZero: true, grid: { color: tok('--k-border-light', '#eef0f1') }, border: { display: false }, ticks: { color: pal.muted, stepSize: 1 } }
        }
      }
    }));

    const byLesion = countBy(data, 16).filter(l => l[0] !== 'Sin Definir');
    const coloresLesion = byLesion.map((l, i) => paletaSerie[i % paletaSerie.length]);
    dashCharts.push(new Chart(document.getElementById('kChartTipoLesion'), {
      type: 'doughnut',
      data: { labels: byLesion.map(l => l[0]), datasets: [{ data: byLesion.map(l => l[1]), backgroundColor: coloresLesion, borderWidth: 0, hoverOffset: 6 }] },
      options: {
        responsive: true, maintainAspectRatio: false, cutout: '62%',
        plugins: { legend: { display: false } }
      }
    }));
    _pintarLeyenda('kChartTipoLesionLegend', byLesion.map((l, i) => ({ label: l[0], value: l[1], color: coloresLesion[i] })));

  }

  function renderTop5(data) {
    const total = data.length || 1;
    const byMec = countBy(data, 13).slice(0, 5);
    const byLug = countBy(data, 14).slice(0, 5);
    const tableHtml = items => `<table class="kair-s323-top5-table">
      <thead><tr><th>#</th><th>Concepto</th><th>Cant.</th><th>%</th></tr></thead>
      <tbody>${items.map((it, i) => {
        const pct = ((it[1] / total) * 100).toFixed(1);
        return `<tr><td style="font-weight:600;">${i + 1}</td><td>${escHtml(it[0])}</td><td><strong>${it[1]}</strong></td>
          <td class="kair-s323-pct-cell"><div style="display:flex;align-items:center;gap:8px;">
            <div class="kair-s323-progress-bar-wrap" style="flex:1;"><div class="kair-s323-progress-bar" style="width:${pct}%;"></div></div>
            <span style="font-size:0.78rem;color:var(--k-text-muted);min-width:38px;">${pct}%</span>
          </div></td></tr>`;
      }).join('')}</tbody></table>`;
    const m = document.getElementById('kTop5Mecanismos');
    const l = document.getElementById('kTop5Lugares');
    if (m) m.innerHTML = tableHtml(byMec);
    if (l) l.innerHTML = tableHtml(byLug);
  }

  function renderRecommendations(data) {
    const recs = [];
    const byMec = countBy(data, 13);
    if (byMec.length) {
      const top = byMec[0];
      recs.push(`<strong>Control de "${top[0]}":</strong> Este mecanismo representa el ${(top[1] / data.length * 100).toFixed(0)}% de los eventos (${top[1]} casos). Se recomienda implementar barreras de control específicas, señalización visible y capacitaciones enfocadas en la prevención. Realizar inspecciones periódicas en las áreas donde se presenta con mayor frecuencia.`);
    }
    const byParte = countBy(data, 12);
    if (byParte.length) {
      const top = byParte[0];
      const p = top[0].toLowerCase();
      let ppe = 'elementos de protección personal específicos para la zona afectada';
      if (p.includes('mano')) ppe = 'guantes de protección adecuados al tipo de labor, evitar el uso de herramientas defectuosas';
      else if (p.includes('pie')) ppe = 'calzado de seguridad con puntera reforzada, mantener pisos limpios y secos';
      else if (p.includes('cabeza')) ppe = 'casco de seguridad en zonas de riesgo de caída de objetos, verificar estabilidad de estanterías';
      else if (p.includes('ojo')) ppe = 'gafas de seguridad para tareas de limpieza y manipulación de químicos';
      else if (p.includes('inferior') || p.includes('miembro')) ppe = 'protección para extremidades inferiores, ejercicios de calentamiento antes de actividades deportivas';
      recs.push(`<strong>Protección de "${top[0]}":</strong> Con ${top[1]} casos (${(top[1] / data.length * 100).toFixed(0)}%), se recomienda suministrar y exigir el uso de ${ppe}. Realizar charlas de autocuidado enfocadas en esta parte del cuerpo.`);
    }
    const topMonths = countBy(data, 2).slice(0, 3).map(m => m[0]);
    if (topMonths.length >= 2) recs.push(`<strong>Patrón estacional:</strong> Los meses de ${topMonths.join(', ')} concentran la mayor cantidad de eventos. Se recomienda intensificar las campañas de prevención durante estos periodos, reforzando la supervisión y la dotación de EPP.`);
    const byLugar = countBy(data, 14);
    if (byLugar.length) {
      const top = byLugar[0];
      recs.push(`<strong>Mejora de infraestructura en "${top[0]}":</strong> Con ${top[1]} eventos (${(top[1] / data.length * 100).toFixed(0)}%), es crítico realizar una evaluación de condiciones de seguridad. Mejorar iluminación, señalización y superficies de tránsito.`);
    }
    const depCount = data.filter(r => r[8] === 'Deportivo').length;
    if (depCount >= 3) recs.push(`<strong>Eventos deportivos (${depCount} casos):</strong> Implementar protocolo de calentamiento obligatorio. Evaluar pólizas adicionales para actividades recreativas y considerar la regulación de prácticas de alto contacto.`);
    const stairCount = data.filter(r => r[14] === 'Escaleras').length;
    if (stairCount >= 3) recs.push(`<strong>Seguridad en escaleras (${stairCount} casos):</strong> Instalar antiadherentes en peldaños, mejorar iluminación, colocar pasamanos en ambos lados y señalizar visiblemente el riesgo.`);
    if (!recs.length) recs.push('No hay suficientes datos para generar recomendaciones específicas.');
    const el = document.getElementById('kRecsList');
    if (el) el.innerHTML = recs.map(r => `<li>${r}</li>`).join('');
  }

  function renderDashboard() {
    const df = getDashFilters();
    const periodText = document.getElementById('kPeriodText');
    if (periodText) periodText.textContent = `${df.desde} – ${df.hasta}`;
    const filtered = filterData(df);
    renderKPIs(filtered, df);
    renderSGSST(filtered, df);
    renderAlerts(filtered);
    renderCharts(filtered);
    renderTop5(filtered);
    renderRecommendations(filtered);
  }

  /* ==========================================================
     📦 1230 — ARL COLMENA: conectar y bajar el Excel de accidentes
     El botón vive acá (3.2.3) porque es donde el owner lee la información del
     Excel. El puente (main/arl-colmena-bridge.js) hace el login en una
     ventana real; este módulo solo pasa lo que el owner escribió y relee la
     tabla cuando el archivo cae en la carpeta del 3.2.3.
     ========================================================== */
  const arlEstado = { estado: 'cerrado', cargando: false, exportarAlConectar: false };

  function arlApi() {
    return (typeof window !== 'undefined' && window.electronAPI) ? window.electronAPI : null;
  }

  /**
   * 📦 1231 — Dónde quedó el Excel. El owner no lo encontraba porque la UI
   * solo mostraba el nombre del archivo: ahora se muestra la ruta completa y
   * hay un botón para abrir la carpeta.
   */

  function pintarFuente() {
    const fuente = document.getElementById('kFuenteArchivo');
    const abrir = document.getElementById('kFuenteAbrirBtn');
    const archivo = moduleState.archivo || '';
    const ruta = moduleState.rutaArchivo || '';
    if (fuente) {
      fuente.textContent = archivo ? ('Fuente: ' + archivo) : '';
      fuente.title = ruta || (archivo ? 'El archivo que se está leyendo' : '');
    }
    if (abrir) {
      if (ruta) {
        abrir.hidden = false;
        abrir.setAttribute('aria-label', 'Abrir la carpeta donde está ' + archivo);
      } else {
        abrir.hidden = true;
      }
    }
  }

  /** La carpeta de una ruta (sin el nombre del archivo). */
  function carpetaDe(ruta) {
    if (!ruta) return '';
    const m = String(ruta).replace(/\\/g, '/').match(/^(.*)\/[^/]*$/);
    return m ? m[1] : '';
  }

  /**
   * 📦 1231 — El aviso emergente: aparece SOLO cuando hay algo que avisar
   * (la descarga quedó, o no se pudo exportar). No es una sección fija.
   */
  function mostrarAvisoArl(titulo, detalle, carpeta, esError) {
    const panel = document.getElementById('arlAvisoPanel');
    const t = document.getElementById('arlAvisoTitulo');
    const d = document.getElementById('arlAvisoDetalle');
    const abrir = document.getElementById('arlAvisoAbrir');
    if (!panel) return;
    if (t) t.textContent = titulo || '';
    if (d) {
      d.textContent = detalle || '';
      d.title = detalle || '';
    }
    if (abrir) {
      if (carpeta) {
        abrir.hidden = false;
        abrir.onclick = function () { abrirCarpeta(carpeta); };
      } else {
        abrir.hidden = true;
      }
    }
    panel.classList.toggle('is-error', !!esError);
    panel.classList.add('is-open');
  }

  function cerrarAvisoArl() {
    const panel = document.getElementById('arlAvisoPanel');
    if (panel) panel.classList.remove('is-open');
  }

  /** Abre la carpeta donde quedó el Excel (en el explorador de Windows). */
  async function abrirCarpeta(carpeta) {
    const api = arlApi();
    if (!api || !api.openPath || !carpeta) return;
    try {
      await api.openPath(carpeta);
    } catch (e) {
      console.error('[3.2.3][ARL] No se pudo abrir la carpeta:', e);
    }
  }

  /**
   * 📦 1231 — La app hace sola lo que el owner hacía a mano: abre el reporte
   * de la ARL, busca y exporta el Excel. La carpeta de destino se prepara
   * ANTES (así el archivo no se va al Descargas de Windows, que es donde
   * nadie lo encuentra después).
   */
  async function exportarArl() {
    const api = arlApi();
    if (!api || !api.arlExportar) return;
    try {
      const carpeta = await prepararDestinoArl();
      // 📦1233: la empresa, para que el bridge elija el contrato del portal.
      const res = await api.arlExportar({ empresa: moduleState.companyName });
      if (res && res.success && res.data) {
        const ruta = res.data.ruta || '';
        // 📦1240: si el aviso de estado YA leyo este archivo, el aviso que
        // queda es el de la lectura ('Excel leido y tabla actualizada'): el
        // 'Excel descargado' no lo pisa.
        const yaLeido = ruta && moduleState.ultimaRutaLeida === ruta &&
          (Date.now() - moduleState.ultimaLecturaTs) < 5000;
        if (!yaLeido) {
          mostrarAvisoArl(
            'Excel descargado',
            ruta || (res.data.nombre || ''),
            res.data.carpeta || carpetaDe(ruta) || carpeta || '',
            false
          );
        }
        // 📦1238: la ruta exacta del Excel recien descargado (si vino).
        await cargarDatosEmpresa(ruta);
      } else {
        const err = (res && res.error) || {};
        if (err.code === 'CONECTATE_PRIMERO') {
          // 📦 1232: cuando termine el ingreso, la descarga sigue SOLA.
          arlEstado.exportarAlConectar = true;
          mostrarAvisoArl('Conectate con la ARL', 'Cuando entres, la app sigue sola: busca el reporte y baja el Excel.', '', true);
          openArlModal();
        } else if (err.code === 'EXPORT_MANUAL') {
          mostrarAvisoArl('Hacé clic en el botón de Excel', 'La ventana de la ARL quedó lista. El archivo se guarda solo en la carpeta del 3.2.3.', carpeta || '', true);
        } else {
          mostrarAvisoArl('No se pudo descargar el Excel', (err && err.message) || 'Revisá la ventana de la ARL.', '', true);
        }
      }
    } catch (e) {
      console.error('[3.2.3][ARL] Error exportando:', e);
      mostrarAvisoArl('No se pudo descargar el Excel', (e && e.message) || 'Revisá la ventana de la ARL.', '', true);
    }
  }

  function setupArlModal() {
    const connectBtn = document.getElementById('arlConnectBtn');
    const overlay = document.getElementById('arlModal');   // el fondo ES el backdrop
    const closeBtn = document.getElementById('arlModalClose');
    const cancelBtn = document.getElementById('arlModalCancel');
    const submitBtn = document.getElementById('arlModalSubmit');
    const userInput = document.getElementById('arlUserInput');
    const passInput = document.getElementById('arlPassInput');
    const rememberInput = document.getElementById('arlRememberInput');

    if (connectBtn) connectBtn.addEventListener('click', openArlModal);
    if (closeBtn) closeBtn.addEventListener('click', closeArlModal);
    if (cancelBtn) cancelBtn.addEventListener('click', closeArlModal);
    // Solo cierra si el clic fue en el FONDO. El backdrop es el contenedor
    // del modal: un clic dentro (escribir el usuario, por ejemplo) tambien
    // sube hasta aca y el modal se cerraba solo.
    if (overlay) overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeArlModal();
    });
    if (submitBtn) submitBtn.addEventListener('click', submitArl);
    if (userInput) userInput.addEventListener('input', updateArlSubmitState);
    if (passInput) passInput.addEventListener('input', updateArlSubmitState);
    if (rememberInput) rememberInput.addEventListener('change', updateArlSubmitState);
    const avisoCerrar = document.getElementById('arlAvisoCerrar');
    if (avisoCerrar) avisoCerrar.addEventListener('click', cerrarAvisoArl);
    const fuenteAbrir = document.getElementById('kFuenteAbrirBtn');
    if (fuenteAbrir) fuenteAbrir.addEventListener('click', function () {
      const carpeta = carpetaDe(moduleState.rutaArchivo);
      if (carpeta) abrirCarpeta(carpeta);
    });

    // Enter en el campo dispara el mismo Conectar.
    const form = document.getElementById('arlForm');
    if (form) form.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      submitArl();
    });
  }

  function updateArlSubmitState() {
    const submitBtn = document.getElementById('arlModalSubmit');
    const userInput = document.getElementById('arlUserInput');
    const passInput = document.getElementById('arlPassInput');
    if (!submitBtn) return;
    const listo = !!(userInput && userInput.value.trim() && passInput && passInput.value);
    submitBtn.disabled = !listo || arlEstado.cargando;
  }

  async function openArlModal() {
    const modal = document.getElementById('arlModal');
    const hint = document.getElementById('arlModalHint');
    const userInput = document.getElementById('arlUserInput');
    const passInput = document.getElementById('arlPassInput');
    const rememberInput = document.getElementById('arlRememberInput');
    if (!modal) return;
    modal.style.display = 'flex';
    if (passInput) passInput.value = '';
    if (hint) hint.textContent = '';
    // 📦1237: si las credenciales quedaron guardadas, se recuerdan los DOS
    // campos (usuario y clave) para que el modal no las vuelva a pedir.
    try {
      const api = arlApi();
      const st = api ? await api.arlCredencialesEstado() : null;
      if (st && st.success && st.data && st.data.guardadas) {
        if (st.data.usuario && userInput) userInput.value = st.data.usuario;
        if (st.data.clave && passInput) passInput.value = st.data.clave;
        if (rememberInput && (st.data.usuario || st.data.clave)) rememberInput.checked = true;
      }
    } catch (e) { /* sin credenciales guardadas: se escriben las dos */ }
    updateArlSubmitState();
    setTimeout(function () { if (userInput) userInput.focus(); }, 50);
  }

  function closeArlModal() {
    const modal = document.getElementById('arlModal');
    if (modal) modal.style.display = 'none';
    const passInput = document.getElementById('arlPassInput');
    if (passInput) passInput.value = '';
  }

  /**
   * 📦 1230 — La carpeta del 3.2.3 donde tiene que caer el Excel que baja
   * del portal (no en el Descargas de Windows).
   */
  async function prepararDestinoArl() {
    const api = arlApi();
    if (!api || !api.registroEstadisticoCarpeta || !api.arlPrepararDescarga) return null;
    const res = await api.registroEstadisticoCarpeta(moduleState.companyName);
    if (!res || !res.success || !res.data || !res.data.subcarpetaArl) return null;
    await api.arlPrepararDescarga({
      carpeta: res.data.subcarpetaArl,
      etiqueta: 'excel-accidentes-arl',
      // 📦1247: el bridge marca la descarga con la empresa dueña.
      empresa: moduleState.companyName || getCurrentCompany()
    });
    return res.data.subcarpetaArl;
  }

  async function submitArl() {
    const userInput = document.getElementById('arlUserInput');
    const passInput = document.getElementById('arlPassInput');
    const rememberInput = document.getElementById('arlRememberInput');
    const hint = document.getElementById('arlModalHint');
    const api = arlApi();
    if (!userInput || !passInput || !api) return;
    const usuario = userInput.value.trim();
    const clave = passInput.value;
    if (!usuario || !clave) return;
    const recordar = rememberInput ? rememberInput.checked : true;

    arlEstado.cargando = true;
    updateArlSubmitState();
    if (hint) hint.textContent = 'Conectando con la ARL...';

    try {
      // El Excel tiene que caer en la carpeta del 3.2.3 (no en el Descargas).
      const carpeta = await prepararDestinoArl();
      if (!carpeta && hint) {
        hint.textContent = 'No se encontró la carpeta 3.2.3: el Excel se guardará en la carpeta de la ARL.';
      }
      const res = await api.arlConectar({ usuario: usuario, clave: clave, recordar: recordar });
      if (res && res.success) {
        const mensaje = (res.data && res.data.mensaje) || 'Conectado con la ARL.';
        if (hint) hint.textContent = mensaje;
        await refrescarEstadoArl();
        // 📦1234: el owner entro. El modal promete que "el Excel de accidentes
        // queda en la carpeta 3.2.3 / ARL Colmena", asi que la descarga sigue
        // sola haya llegado por el boton de conectar o por el de descargar.
        // (Antes, si el owner presionaba "Conectar con la ARL", el flujo
        // terminaba en el ingreso y la app se quedaba en la pantalla del
        // contrato, sin una sola linea de export en el log.)
        arlEstado.exportarAlConectar = false;
        setTimeout(closeArlModal, 300);
        setTimeout(function () { exportarArl(); }, 700);
      } else {
        const err = (res && res.error && res.error.message) || 'No se pudo conectar con la ARL.';
        if (hint) hint.textContent = err;
      }
    } catch (e) {
      console.error('[3.2.3][ARL] Error en submitArl:', e);
      if (hint) hint.textContent = 'No se pudo conectar con la ARL.';
    } finally {
      arlEstado.cargando = false;
      updateArlSubmitState();
    }
  }

  /** Pinta el estado de la conexión (la ventana de la ARL puede seguir abierta). */
  async function refrescarEstadoArl() {
    const api = arlApi();
    if (!api || !api.arlEstado) return;
    try {
      const res = await api.arlEstado();
      if (!res || !res.success) return;
      pintarEstadoArl(res.data && res.data.estado);
    } catch (e) { /* sin estado: el chip se queda quieto */ }
  }

  function pintarEstadoArl(estado) {
    arlEstado.estado = estado || 'cerrado';
    const status = document.getElementById('arlStatus');
    if (!status) return;
    if (arlEstado.estado === 'conectado') status.textContent = 'Conectado con la ARL';
    else if (arlEstado.estado === 'manual') status.textContent = 'Completá el ingreso en la ventana de la ARL';
    else if (arlEstado.estado === 'connecting') status.textContent = 'Conectando...';
    else status.textContent = '';
  }

  /**
   * 📦 1230 — Cuando el Excel del portal cae en la carpeta del 3.2.3, la
   * tabla se relee sola (el archivo nuevo es el que hay que ver).
   */
  function escucharEstadoArl() {
    const api = arlApi();
    if (!api || !api.onArlEstadoCambio) return;
    // Una sola escucha: si el modulo se vuelve a abrir, la vieja se retira.
    if (window.__kairS323ArlUnsubscribe) {
      try { window.__kairS323ArlUnsubscribe(); } catch (e) { /* la vieja ya no esta */ }
      window.__kairS323ArlUnsubscribe = null;
    }
    window.__kairS323ArlUnsubscribe = api.onArlEstadoCambio(function (info) {
      if (!info) return;
      pintarEstadoArl(info.estado);
      if (info.descarga) {
        // 📦1247: una corrida automatica baja el Excel de TODAS las empresas.
        // Esta vista es de UNA empresa: si la descarga es de otra, no se toca
        // la tabla ni se pisa el archivo que el owner esta mirando.
        const empresaActual = moduleState.companyName || getCurrentCompany();
        if (info.descarga.empresa && !_mismaEmpresa(info.descarga.empresa, empresaActual)) {
          console.log('[3.2.3][ARL] Descarga de otra empresa ignorada:', info.descarga.empresa, '->', empresaActual);
          return;
        }
        console.log('[3.2.3][ARL] Excel descargado:', info.descarga.nombre);
        // 📦 1231: el aviso dice el nombre y la ruta (lo que el owner no encontraba).
        mostrarAvisoArl(
          'Excel descargado',
          info.descarga.ruta || info.descarga.nombre || '',
          carpetaDe(info.descarga.ruta),
          false
        );
        // 📦1238: el archivo recien bajado es el que se lee (ruta exacta).
        cargarDatosEmpresa(info.descarga.ruta || null);
      }
    });
  }

  /* ==========================================================
     TAB SWITCHING
     ========================================================== */
  function bindTabs() {
    document.querySelectorAll('.kair-s323-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.kair-s323-tab').forEach(t => t.classList.remove('active'));
        document.querySelectorAll('.kair-s323-panel').forEach(p => p.classList.remove('active'));
        tab.classList.add('active');
        if (tab.dataset.tab === 'datos') {
          document.getElementById('panelDatos').classList.add('active');
        } else {
          document.getElementById('panelTablero').classList.add('active');
          if (DATA.length) setTimeout(renderDashboard, 50);
        }
      });
    });
  }

  /* ==========================================================
     📦 1246 — LA DESCARGA AUTOMÁTICA (lunes y viernes)
     El reloj vive en el proceso principal (main/arl-programador.js): el botón
     de acá solo configura (qué días, qué hora) y muestra cómo terminó la
     última corrida. El módulo NO programa nada: programa el main.
     ========================================================== */
  const autoEstado = {
    activa: true,
    dias: [1, 5],
    diasElegidos: [1, 5],
    hora: '09:00',
    mostrarVentana: false,
    empresas: [],
    ultimaCorrida: null,
    proxima: null,
    abierto: false
  };

  /* ==========================================================
     📦1248 — EL PROGRESO REAL DE LA DESCARGA (botón Automática)
     4 fases: Sesión, Consulta, Descarga y Validación. Los avisos
     llegan del proceso principal por `arl:progreso`; la fase 4 se
     cierra acá cuando termina de leerse el Excel y se actualiza la
     tabla. No hay datos simulados: si un aviso no llega, la fase
     queda en espera.
     ========================================================== */
  const FASES_PROGRESO = ['Sesión', 'Consulta', 'Descarga', 'Validación'];
  const ESTADO_FASE_PROGRESO = {
    pending: 'En espera',
    running: 'En curso',
    done: 'Completada',
    error: 'Error'
  };

  const arlProgreso = {
    estado: 'reposo',          // reposo | corriendo | validando | terminado | error | ajeno
    empresa: '',
    ajenaEmpresa: '',
    fase: 0,
    pct: 0,
    mensaje: '',
    inicioTs: 0,
    finTs: 0,
    corrida: 0,
    origen: 'manual',
    fases: [],
    detalleAbierto: false,
    temporizador: null
  };

  function _fasesVaciasProgreso() {
    return FASES_PROGRESO.map(function () {
      return { estado: 'pending', mensaje: '', logs: [] };
    });
  }
  arlProgreso.fases = _fasesVaciasProgreso();

  function _empresaActualArl() {
    return moduleState.companyName || getCurrentCompany() || '';
  }

  function _progresoPropioEnCurso() {
    return arlProgreso.estado === 'corriendo' || arlProgreso.estado === 'validando';
  }

  function _progresoPropioVisible() {
    return arlProgreso.estado === 'corriendo' || arlProgreso.estado === 'validando' ||
      arlProgreso.estado === 'terminado' || arlProgreso.estado === 'error';
  }

  function _horaProgreso() {
    const d = new Date();
    function dos(n) { return (n < 10 ? '0' : '') + n; }
    return dos(d.getHours()) + ':' + dos(d.getMinutes()) + ':' + dos(d.getSeconds());
  }

  function _tiempoLegibleProgreso(ms) {
    const s = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
    if (s < 60) return s + 's';
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m + 'm ' + (r < 10 ? '0' : '') + r + 's';
  }

  function _agregarLogProgreso(indice, texto, nivel) {
    if (!texto) return;
    const f = arlProgreso.fases[indice];
    if (!f) return;
    const ultimo = f.logs.length ? f.logs[f.logs.length - 1] : null;
    if (ultimo && ultimo.texto === texto && ultimo.nivel === (nivel || 'info')) return;
    f.logs.push({ hora: _horaProgreso(), texto: String(texto), nivel: nivel || 'info' });
    if (f.logs.length > 30) f.logs.shift();
  }

  function _detenerRelojProgreso() {
    if (arlProgreso.temporizador) {
      clearTimeout(arlProgreso.temporizador);
      arlProgreso.temporizador = null;
    }
  }

  function _detenerTiemposProgreso() {
    _detenerRelojProgreso();
  }

  function _asegurarRelojProgreso() {
    if (arlProgreso.temporizador) return;
    function paso() {
      arlProgreso.temporizador = null;
      if (arlProgreso.estado !== 'corriendo' && arlProgreso.estado !== 'validando') return;
      pintarProgreso();
      if (arlProgreso.estado === 'corriendo' || arlProgreso.estado === 'validando') {
        arlProgreso.temporizador = setTimeout(paso, 1000);
      }
    }
    arlProgreso.temporizador = setTimeout(paso, 1000);
  }

  function _reiniciarProgresoUI() {
    _detenerTiemposProgreso();
    arlProgreso.estado = 'reposo';
    arlProgreso.empresa = '';
    arlProgreso.ajenaEmpresa = '';
    arlProgreso.fase = 0;
    arlProgreso.pct = 0;
    arlProgreso.mensaje = '';
    arlProgreso.inicioTs = 0;
    arlProgreso.finTs = 0;
    arlProgreso.corrida = 0;
    arlProgreso.origen = 'manual';
    arlProgreso.fases = _fasesVaciasProgreso();
    arlProgreso.detalleAbierto = false;
  }

  /* 📦1254 — LA ÚLTIMA DESCARGA SOBREVIVE AL REINICIO.
     El visual rico del botón (4 fases, mensaje y avisos) se guarda por
     empresa cuando termina bien o mal, y se restaura al abrir el módulo.
     Ya NO se borra solo a los 6/10 segundos: el owner siempre ve cómo
     terminó la última descarga de la empresa hasta que corra otra. */
  function _copiaFasesProgreso() {
    return (arlProgreso.fases || []).map(function (f) {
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

  function _snapshotUltimaDescarga(empresa) {
    return {
      estado: arlProgreso.estado,
      empresa: empresa || arlProgreso.empresa || _empresaActualArl(),
      fase: arlProgreso.fase || 0,
      pct: arlProgreso.pct || 0,
      mensaje: arlProgreso.mensaje || '',
      inicioTs: arlProgreso.inicioTs || 0,
      finTs: arlProgreso.finTs || 0,
      origen: arlProgreso.origen || 'manual',
      fases: _copiaFasesProgreso(),
      validado: true
    };
  }

  function _persistirUltimaDescarga() {
    if (arlProgreso.estado !== 'terminado' && arlProgreso.estado !== 'error') return;
    const api = arlApi();
    if (!api || !api.arlUltimaDescargaGuardar) return;
    const empresa = arlProgreso.empresa || _empresaActualArl();
    if (!empresa) return;
    const descarga = _snapshotUltimaDescarga(empresa);
    try {
      const r = api.arlUltimaDescargaGuardar({ empresa: empresa, descarga: descarga });
      if (r && typeof r.catch === 'function') r.catch(function () { /* sigue en pantalla */ });
    } catch (e) { /* si no se puede guardar, el visual sigue en pantalla */ }
  }

  function _aplicarUltimaDescarga(reg) {
    if (!reg || (reg.estado !== 'terminado' && reg.estado !== 'error')) return false;
    // Lo que se está viendo en vivo manda: lo guardado no pisa una corrida.
    if (arlProgreso.estado !== 'reposo') return false;
    const terminado = reg.estado === 'terminado';
    arlProgreso.estado = reg.estado;
    arlProgreso.empresa = reg.empresa || _empresaActualArl();
    arlProgreso.ajenaEmpresa = '';
    arlProgreso.fase = terminado ? 4 : (Number(reg.fase) || 0);
    arlProgreso.pct = terminado ? 100 : Math.max(0, Math.min(100, Number(reg.pct) || 0));
    arlProgreso.mensaje = String(reg.mensaje || (terminado ? 'Proceso completado' : 'No se pudo descargar el Excel de la ARL.'));
    arlProgreso.inicioTs = Number(reg.inicioTs) || 0;
    arlProgreso.finTs = Number(reg.finTs) || 0;
    arlProgreso.origen = reg.origen === 'automatico' ? 'automatico' : 'manual';
    arlProgreso.corrida = 0;
    const fases = _fasesVaciasProgreso();
    if (Array.isArray(reg.fases)) {
      for (let i = 0; i < FASES_PROGRESO.length; i++) {
        const f = reg.fases[i];
        if (!f || typeof f !== 'object') continue;
        if (f.estado === 'running' || f.estado === 'done' || f.estado === 'error') {
          fases[i].estado = f.estado;
        }
        fases[i].mensaje = String(f.mensaje || '');
        if (Array.isArray(f.logs)) {
          fases[i].logs = f.logs.slice(-30).map(function (l) {
            const x = (l && typeof l === 'object') ? l : {};
            return {
              hora: String(x.hora || ''),
              texto: String(x.texto || ''),
              nivel: x.nivel || 'info'
            };
          });
        }
      }
    }
    arlProgreso.fases = fases;
    arlProgreso.detalleAbierto = false;
    return true;
  }

  async function cargarUltimaDescarga() {
    const api = arlApi();
    if (!api || !api.arlUltimaDescargaLeer) return;
    const empresa = _empresaActualArl();
    if (!empresa) return;
    try {
      const res = await api.arlUltimaDescargaLeer({ empresa: empresa });
      if (window.__kairS323Sesion !== _sesion) return;
      if (arlProgreso.estado !== 'reposo') return;
      if (!res || !res.success || !res.data || !res.data.ultima) return;
      const ultima = res.data.ultima;
      if (ultima.empresa && !_mismaEmpresa(ultima.empresa, _empresaActualArl())) return;
      if (!_aplicarUltimaDescarga(ultima)) return;
      pintarProgreso();
    } catch (e) {
      // Sin historia guardada: el botón queda en reposo como siempre.
    }
  }

  /** 'vie 09:00' de la próxima corrida (la fecha y hora que devuelve el main). */
  function _proximaTextoAuto() {
    if (!autoEstado.activa) return 'Apagada';
    if (!autoEstado.proxima) return 'Próxima: —';
    const d = new Date(autoEstado.proxima);
    if (isNaN(d.getTime())) return 'Próxima: —';
    function dos(n) { return (n < 10 ? '0' : '') + n; }
    return 'Próxima: ' + DIAS_CORTOS[d.getDay()] + ' ' + dos(d.getHours()) + ':' + dos(d.getMinutes());
  }

  function pintarProgreso() {
    const wrap = document.getElementById('kAutoWrap');
    if (!wrap) return;
    const visiblePropio = _progresoPropioVisible();
    const esAjeno = arlProgreso.estado === 'ajeno';
    const terminado = arlProgreso.estado === 'terminado';
    const conError = arlProgreso.estado === 'error';

    wrap.classList.toggle('is-progreso', visiblePropio);
    wrap.classList.toggle('is-ajena', esAjeno);
    wrap.classList.toggle('is-terminado', terminado);
    wrap.classList.toggle('is-error', conError);
    wrap.classList.toggle('is-open', !!autoEstado.abierto);

    const prox = document.getElementById('kAutoProxima');
    if (prox) prox.textContent = _proximaTextoAuto();
    const gear = document.getElementById('kAutoGear');
    if (gear) gear.setAttribute('aria-expanded', autoEstado.abierto ? 'true' : 'false');

    const ajena = document.getElementById('kAutoAjena');
    if (ajena) {
      ajena.textContent = esAjeno && arlProgreso.ajenaEmpresa
        ? ('Automatización en curso · ' + arlProgreso.ajenaEmpresa)
        : 'Automatización en curso';
    }

    const faseEl = document.getElementById('kAutoProgFase');
    const pctEl = document.getElementById('kAutoProgPct');
    const tiempoEl = document.getElementById('kAutoProgTiempo');
    const fillEl = document.getElementById('kAutoProgFill');
    const msgEl = document.getElementById('kAutoProgMsg');

    const pctMostrar = terminado ? 100 : Math.max(0, Math.min(100, Number(arlProgreso.pct) || 0));
    if (faseEl) {
      if (terminado) faseEl.textContent = 'Proceso completado';
      else if (conError) {
        // 📦1254: un error guardado por el main no sabe en qué fase falló
        // (fase 0): se dice "Error en la descarga", no una fase inventada.
        const nf = Number(arlProgreso.fase) || 0;
        faseEl.textContent = (nf >= 1 && nf <= 4)
          ? ('Error en ' + FASES_PROGRESO[nf - 1])
          : 'Error en la descarga';
      } else if (arlProgreso.estado === 'validando') faseEl.textContent = 'Validación';
      else faseEl.textContent = FASES_PROGRESO[(arlProgreso.fase || 1) - 1] || FASES_PROGRESO[0];
    }
    if (pctEl) {
      if (terminado) {
        pctEl.innerHTML = '100% <svg class="kair-s323-auto-prog-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
      } else if (conError) pctEl.textContent = pctMostrar > 0 ? (pctMostrar + '%') : '—';
      else pctEl.textContent = pctMostrar + '%';
    }
    if (tiempoEl) {
      const fin = (terminado || conError) && arlProgreso.finTs ? arlProgreso.finTs : Date.now();
      tiempoEl.textContent = arlProgreso.inicioTs
        ? _tiempoLegibleProgreso(fin - arlProgreso.inicioTs)
        : '0s';
    }
    if (fillEl) fillEl.style.width = (conError ? Math.max(pctMostrar, 0) : pctMostrar) + '%';
    if (msgEl) {
      msgEl.textContent = arlProgreso.mensaje || (terminado ? 'Proceso completado' : 'Preparando…');
    }

    // Los 4 nodos: su estado sale de las fases reales, no de un temporizador.
    const nodos = wrap.querySelectorAll('.kair-s323-auto-prog-nodo');
    Array.prototype.forEach.call(nodos, function (n) {
      const f = Number(n.getAttribute('data-fase'));
      const fase = arlProgreso.fases[f - 1];
      const est = fase ? fase.estado : 'pending';
      n.classList.toggle('is-done', est === 'done');
      n.classList.toggle('is-running', est === 'running');
      n.classList.toggle('is-error', est === 'error');
    });

    // El detalle flotante.
    const detalle = document.getElementById('kAutoDetalle');
    const abierto = !!arlProgreso.detalleAbierto && visiblePropio;
    if (detalle) {
      detalle.classList.toggle('is-open', abierto);
      detalle.setAttribute('aria-hidden', abierto ? 'false' : 'true');
    }
    if (visiblePropio) {
      const titulo = document.getElementById('kAutoDetalleTitulo');
      if (titulo) {
        titulo.textContent = terminado ? 'Descarga completada'
          : (conError ? 'La descarga no se pudo completar'
            : (arlProgreso.estado === 'validando' ? 'Validando el Excel…' : 'Progreso de la descarga'));
      }
      const emp = document.getElementById('kAutoDetalleEmpresa');
      if (emp) emp.textContent = arlProgreso.empresa || _empresaActualArl();

      const lista = document.getElementById('kAutoDetalleFases');
      if (lista) {
        // Solo las 4 filas de fase: los <li> de los avisos van anidados dentro
        // de cada fila y no son fases.
        const items = lista.children;
        Array.prototype.forEach.call(items, function (li, i) {
          const fase = arlProgreso.fases[i] || { estado: 'pending', logs: [] };
          li.className = 'is-' + (fase.estado || 'pending');
          const nombre = li.querySelector('.kair-s323-auto-detalle-nombre');
          if (nombre) nombre.textContent = FASES_PROGRESO[i];
          const est = li.querySelector('.kair-s323-auto-detalle-estado');
          if (est) est.textContent = ESTADO_FASE_PROGRESO[fase.estado] || ESTADO_FASE_PROGRESO.pending;
          const logs = li.querySelector('.kair-s323-auto-detalle-logs');
          if (logs) {
            logs.innerHTML = (fase.logs || []).map(function (l) {
              return '<li class="nivel-' + escHtml(l.nivel || 'info') + '">' +
                '<span class="kair-s323-auto-detalle-hora">' + escHtml(l.hora || '') + '</span>' +
                escHtml(l.texto || '') + '</li>';
            }).join('');
          }
        });
      }
    }
  }

  function _iniciarProgresoArl(ev) {
    ev = ev || {};
    const empresa = ev.empresa || _empresaActualArl();
    _reiniciarProgresoUI();
    arlProgreso.estado = 'corriendo';
    arlProgreso.empresa = empresa || '';
    arlProgreso.inicioTs = Date.now();
    arlProgreso.corrida = ev.corrida || 0;
    arlProgreso.origen = ev.origen || 'manual';
    arlProgreso.fases = _fasesVaciasProgreso();
    arlProgreso.mensaje = 'Iniciando la descarga…';
    autoEstado.abierto = false;
    _agregarLogProgreso(0, 'Descarga iniciada (' + (arlProgreso.origen === 'automatico' ? 'automática' : 'manual') + ')', 'info');
    _asegurarRelojProgreso();
    pintarAuto();
  }

  function _faseProgresoArl(ev) {
    if (!ev) return;
    if (arlProgreso.corrida && ev.corrida && ev.corrida < arlProgreso.corrida) return;
    if (!_progresoPropioEnCurso() && arlProgreso.estado !== 'terminado' && arlProgreso.estado !== 'error') {
      // La vista se abrió con la descarga ya empezada: se arranca desde acá.
      _iniciarProgresoArl({ empresa: ev.empresa, corrida: ev.corrida, origen: ev.origen || 'manual' });
    }
    if (arlProgreso.estado === 'terminado') return;
    if (arlProgreso.estado === 'error' && ev.estado !== 'error') return;

    const f = Math.max(1, Math.min(4, Number(ev.fase) || 1));
    if (ev.corrida && !arlProgreso.corrida) arlProgreso.corrida = ev.corrida;

    // Las fases anteriores ya están hechas si el aviso llegó a esta.
    for (let i = 0; i < f - 1; i++) {
      if (arlProgreso.fases[i] && arlProgreso.fases[i].estado !== 'done' && arlProgreso.fases[i].estado !== 'error') {
        arlProgreso.fases[i].estado = 'done';
      }
    }
    let estadoFase = 'running';
    if (ev.estado === 'done') estadoFase = 'done';
    else if (ev.estado === 'error') estadoFase = 'error';
    const fase = arlProgreso.fases[f - 1];
    if (fase) {
      fase.estado = estadoFase;
      if (ev.mensaje) fase.mensaje = String(ev.mensaje);
    }
    if (ev.mensaje) _agregarLogProgreso(f - 1, ev.mensaje, ev.nivel || 'info');
    arlProgreso.fase = f;
    if (typeof ev.pct === 'number' && isFinite(ev.pct)) {
      arlProgreso.pct = Math.max(Number(arlProgreso.pct) || 0, Math.max(0, Math.min(100, Math.round(ev.pct))));
    }
    if (ev.mensaje) arlProgreso.mensaje = String(ev.mensaje);

    if (ev.estado === 'error') {
      arlProgreso.estado = 'error';
      arlProgreso.finTs = Date.now();
      arlProgreso.mensaje = String(ev.mensaje || 'No se pudo descargar el Excel de la ARL.');
      _detenerRelojProgreso();
      _persistirUltimaDescarga();
    } else if (f >= 4) {
      arlProgreso.estado = 'validando';
    } else {
      arlProgreso.estado = 'corriendo';
    }
    pintarProgreso();
  }

  function _terminarProgresoOk(mensaje) {
    arlProgreso.estado = 'terminado';
    arlProgreso.fase = 4;
    arlProgreso.pct = 100;
    arlProgreso.mensaje = mensaje || 'Proceso completado';
    arlProgreso.finTs = Date.now();
    if (arlProgreso.fases[3]) arlProgreso.fases[3].estado = 'done';
    _detenerRelojProgreso();
    _persistirUltimaDescarga();
    pintarProgreso();
  }

  function _finProgresoArl(ev) {
    if (!ev) return;
    if (arlProgreso.corrida && ev.corrida && ev.corrida < arlProgreso.corrida) return;
    if (arlProgreso.estado === 'terminado') return;
    if (!_progresoPropioEnCurso() && arlProgreso.estado !== 'error') {
      _iniciarProgresoArl({ empresa: ev.empresa, corrida: ev.corrida, origen: ev.origen || 'manual' });
    }
    if (ev.ok) {
      if (arlProgreso.fases[3] && arlProgreso.fases[3].estado === 'done') {
        _terminarProgresoOk('Proceso completado');
        return;
      }
      if (arlProgreso.estado === 'error') return;
      // La fase 4 la termina la vista cuando la lectura de la tabla confirma.
      arlProgreso.estado = 'validando';
      arlProgreso.fase = 4;
      arlProgreso.pct = Math.max(Number(arlProgreso.pct) || 0, 98);
      if (arlProgreso.fases[3] && arlProgreso.fases[3].estado === 'pending') {
        arlProgreso.fases[3].estado = 'running';
      }
      const msg = 'Revisando el archivo y actualizando la tabla…';
      arlProgreso.mensaje = msg;
      _agregarLogProgreso(3, msg, 'info');
      _asegurarRelojProgreso();
      pintarProgreso();
      return;
    }
    if (arlProgreso.estado === 'error') return;
    arlProgreso.estado = 'error';
    arlProgreso.mensaje = ev.error || 'No se pudo descargar el Excel de la ARL.';
    const idx = Math.max(0, Math.min(3, (arlProgreso.fase || 1) - 1));
    if (arlProgreso.fases[idx] && arlProgreso.fases[idx].estado !== 'done') {
      arlProgreso.fases[idx].estado = 'error';
    }
    _agregarLogProgreso(idx, arlProgreso.mensaje, 'err');
    arlProgreso.finTs = Date.now();
    _detenerRelojProgreso();
    _persistirUltimaDescarga();
    pintarProgreso();
  }

  /** La fase 4 (Validación) se cierra con la lectura real de la tabla. */
  function _progresoValidacionArl(result, motivo) {
    if (arlProgreso.estado !== 'corriendo' && arlProgreso.estado !== 'validando') return;
    const f4 = arlProgreso.fases[3];
    if (result && result.success) {
      const n = (result.data && result.data.length) ? result.data.length : 0;
      const msg = n > 0
        ? ('Tabla actualizada (' + n + ' registro' + (n === 1 ? '' : 's') + ')')
        : 'Excel leído (sin registros)';
      if (f4) f4.estado = 'done';
      _agregarLogProgreso(3, msg, 'ok');
      arlProgreso.fase = 4;
      arlProgreso.pct = 100;
      _terminarProgresoOk(msg);
      return;
    }
    const m = 'No se pudo leer el Excel' + (motivo ? ': ' + motivo : '');
    if (f4) f4.estado = 'error';
    _agregarLogProgreso(3, m, 'err');
    arlProgreso.estado = 'error';
    arlProgreso.fase = 4;
    arlProgreso.mensaje = m;
    arlProgreso.finTs = Date.now();
    _detenerRelojProgreso();
    _persistirUltimaDescarga();
    pintarProgreso();
  }

  function _eventoProgresoArl(payload) {
    if (!payload || !payload.tipo) return;
    const empresaEvento = payload.empresa || '';
    const actual = _empresaActualArl();
    // Sin empresa (avisos viejos) se toma como de la empresa abierta.
    const propia = !empresaEvento || !actual || _mismaEmpresa(empresaEvento, actual);

    if (!propia) {
      if (payload.tipo === 'inicio') {
        // 📦1254 — El resultado propio (completado o con error) ahora se
        // mantiene visible: una corrida de OTRA empresa no lo pisa.
        if (_progresoPropioEnCurso() || arlProgreso.estado === 'terminado' || arlProgreso.estado === 'error') return;
        _detenerTiemposProgreso();
        arlProgreso.estado = 'ajeno';
        arlProgreso.ajenaEmpresa = empresaEvento;
        arlProgreso.detalleAbierto = false;
        pintarProgreso();
      } else if (payload.tipo === 'fase') {
        // La vista se abrió con otra empresa ya en curso: se muestra el
        // resumen corto (sin tocar lo que se está viendo de la propia).
        if (!_progresoPropioEnCurso() &&
            (arlProgreso.estado === 'reposo' || arlProgreso.estado === 'ajeno')) {
          arlProgreso.estado = 'ajeno';
          arlProgreso.ajenaEmpresa = empresaEvento;
          arlProgreso.detalleAbierto = false;
          pintarProgreso();
        }
      } else if (payload.tipo === 'fin' && arlProgreso.estado === 'ajeno') {
        if (!arlProgreso.ajenaEmpresa || _mismaEmpresa(arlProgreso.ajenaEmpresa, empresaEvento)) {
          arlProgreso.estado = 'reposo';
          arlProgreso.ajenaEmpresa = '';
          pintarProgreso();
        }
      }
      // Fases de otra empresa: solo se mantiene el resumen corto.
      return;
    }

    // 📦1254 — Si el resultado visible es uno RESTAURADO (corrida 0) y llegan
    // fases de una corrida con número, la corrida en vivo manda: la vista se
    // abrió con la descarga ya empezada y se perdió el «inicio».
    if ((payload.tipo === 'fase' || payload.tipo === 'fin') &&
        !arlProgreso.corrida && (Number(payload.corrida) || 0) > 0 &&
        (arlProgreso.estado === 'terminado' || arlProgreso.estado === 'error')) {
      _iniciarProgresoArl(payload);
    }

    if (payload.tipo === 'inicio') {
      _iniciarProgresoArl(payload);
    } else if (payload.tipo === 'fase') {
      _faseProgresoArl(payload);
    } else if (payload.tipo === 'fin') {
      _finProgresoArl(payload);
    }
  }

  function escucharProgresoArl() {
    const api = arlApi();
    if (!api || !api.onArlProgreso) return;
    if (window.__kairS323ProgresoUnsubscribe) {
      try { window.__kairS323ProgresoUnsubscribe(); } catch (e) { /* la vieja ya no esta */ }
      window.__kairS323ProgresoUnsubscribe = null;
    }
    window.__kairS323ProgresoUnsubscribe = api.onArlProgreso(function (payload) {
      try {
        _eventoProgresoArl(payload);
      } catch (e) {
        console.error('[3.2.3][ARL] Error pintando el progreso:', e);
      }
    });
  }

  const DIAS_ETIQUETA = {
    0: 'domingo', 1: 'lunes', 2: 'martes', 3: 'miércoles',
    4: 'jueves', 5: 'viernes', 6: 'sábado'
  };

  const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const DIAS_CORTOS = ['dom', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab'];

  /** '2026-12-18' -> 'vie 18-dic' (la fecha se lee, no se decodifica). */
  function _fechaLegible(fecha) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(fecha || ''));
    if (!m) return String(fecha || '');
    const anio = Number(m[1]);
    const mes = Number(m[2]);
    const dia = Number(m[3]);
    if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return String(fecha);
    const d = new Date(anio, mes - 1, dia);
    if (isNaN(d.getTime())) return String(fecha);
    return DIAS_CORTOS[d.getDay()] + ' ' + dia + '-' + MESES_CORTOS[mes - 1];
  }

  function _diasLegibles(dias) {
    if (!dias || !dias.length) return 'ningún día';
    return dias.map(function (d) { return DIAS_ETIQUETA[d] || ('día ' + d); }).join(' y ');
  }

  function pintarAuto() {
    const btn = document.getElementById('kAutoBtn');
    const panel = document.getElementById('kAutoPanel');
    const activa = document.getElementById('kAutoActiva');
    const ventana = document.getElementById('kAutoVentana');
    const ventanaResumen = document.getElementById('kAutoVentanaResumen');
    const hora = document.getElementById('kAutoHora');
    const resumen = document.getElementById('kAutoResumen');
    const estado = document.getElementById('kAutoEstado');
    const dias = document.getElementById('kAutoDias');

    if (activa) activa.checked = !!autoEstado.activa;
    if (ventana) ventana.checked = !!autoEstado.mostrarVentana;
    if (ventanaResumen) {
      ventanaResumen.textContent = autoEstado.mostrarVentana
        ? 'Encendida: las ventanas de la ARL se ven durante toda la descarga.'
        : 'Apagada: la descarga corre igual, sin abrir ventanas.';
    }
    if (hora) hora.value = autoEstado.hora || '09:00';
    _pintarHoraVisual();
    if (dias) {
      Array.prototype.forEach.call(dias.querySelectorAll('.kair-s323-auto-dia'), function (b) {
        const d = Number(b.getAttribute('data-dia'));
        const marcado = autoEstado.diasElegidos.indexOf(d) >= 0;
        b.classList.toggle('is-on', marcado);
        b.setAttribute('aria-pressed', marcado ? 'true' : 'false');
      });
    }
    if (resumen) {
      if (autoEstado.activa) {
        const empresas = autoEstado.empresas && autoEstado.empresas.length
          ? autoEstado.empresas.length + (autoEstado.empresas.length === 1 ? ' empresa' : ' empresas') + ' con carpeta 3.2.3'
          : 'las empresas con carpeta 3.2.3';
        resumen.textContent = 'La app baja el Excel sola: ' + _diasLegibles(autoEstado.diasElegidos) +
          ' a las ' + (autoEstado.hora || '09:00') + ', para ' + empresas + '.';
      } else {
        resumen.textContent = 'Está apagada. Prendela y la app baja el Excel sola.';
      }
    }
    if (estado) {
      const u = autoEstado.ultimaCorrida;
      if (!u) {
        estado.textContent = 'Todavía no corrió sola.';
      } else {
        const ok = Number(u.ok || 0);
        const tot = Number(u.empresas || 0);
        estado.textContent = 'Última corrida: ' + _fechaLegible(u.fecha) + ' a las ' + (u.hora || '') + ' — ' +
          ok + ' de ' + tot + (tot === 1 ? ' empresa' : ' empresas') +
          (ok === tot ? '.' : ' (hubo fallas: mirá el aviso de la ARL).');
      }
    }
    if (btn) {
      btn.classList.toggle('is-on', !!autoEstado.activa);
      btn.setAttribute('aria-expanded', autoEstado.abierto ? 'true' : 'false');
    }
    const filaActiva = document.getElementById('kAutoFilaActiva');
    if (filaActiva) filaActiva.classList.toggle('is-on', !!autoEstado.activa);
    const filaVentana = document.getElementById('kAutoFilaVentana');
    if (filaVentana) filaVentana.classList.toggle('is-on', !!autoEstado.mostrarVentana);
    if (panel) {
      panel.classList.toggle('is-open', !!autoEstado.abierto);
      panel.setAttribute('aria-hidden', autoEstado.abierto ? 'false' : 'true');
    }
    const gear = document.getElementById('kAutoGear');
    if (gear) gear.setAttribute('aria-expanded', autoEstado.abierto ? 'true' : 'false');
    // 📦1248: el botón puede estar mostrando el progreso real de la descarga.
    pintarProgreso();
  }

  async function cargarAuto() {
    const api = arlApi();
    if (!api || !api.arlProgramacionEstado) return;
    try {
      const res = await api.arlProgramacionEstado();
      if (!res || !res.success || !res.data) return;
      const d = res.data;
      autoEstado.activa = !!d.activa;
      autoEstado.dias = Array.isArray(d.dias) ? d.dias.slice() : [1, 5];
      autoEstado.hora = d.hora || '09:00';
      autoEstado.mostrarVentana = !!d.mostrarVentana;
      autoEstado.empresas = d.empresas || [];
      autoEstado.ultimaCorrida = d.ultimaCorrida || null;
      autoEstado.proxima = d.proxima || null;
      autoEstado.diasElegidos = autoEstado.dias.slice();
      pintarAuto();
    } catch (e) {
      // Sin programacion todavia: el panel queda con el valor por defecto.
    }
  }

  async function guardarAuto() {
    const api = arlApi();
    if (!api || !api.arlProgramacionGuardar) return false;
    const res = await api.arlProgramacionGuardar({
      activa: autoEstado.activa,
      dias: autoEstado.diasElegidos,
      hora: autoEstado.hora,
      mostrarVentana: !!autoEstado.mostrarVentana
    });
    if (res && res.success && res.data) {
      autoEstado.activa = !!res.data.activa;
      autoEstado.dias = res.data.dias.slice();
      autoEstado.hora = res.data.hora;
      autoEstado.mostrarVentana = !!res.data.mostrarVentana;
      autoEstado.diasElegidos = autoEstado.dias.slice();
      autoEstado.proxima = res.data.proxima || null;
    }
    pintarAuto();
    return !!(res && res.success);
  }

  /* 📦1250 — LA HORA, CON EL DESPLEGABLE DE "REGISTRAR AVANCE".
     Mismo patrón que Selección (📦1216): el <input type="time"> nativo
     queda ESCONDIDO y sigue siendo el valor de verdad (el guardado, el
     resumen y el reloj del proceso principal no cambian ni una linea);
     lo que se ve es un toggle tipo select que abre un menu propio con
     la rejilla de cuartos de hora (00:00 a 23:45). */
  let horaMenuAbierto = false;

  function _horasDelPanel() {
    const slots = [];
    for (let h = 0; h < 24; h++) {
      for (let m = 0; m < 60; m += 15) {
        slots.push((h < 10 ? ('0' + h) : String(h)) + ':' + (m < 10 ? ('0' + m) : String(m)));
      }
    }
    return slots;
  }

  function _pintarHoraVisual() {
    const hora = document.getElementById('kAutoHora');
    const texto = document.getElementById('kAutoHoraTexto');
    const chip = document.getElementById('kAutoHoraChip');
    const valor = (hora && hora.value) ? hora.value : '09:00';
    if (texto) texto.textContent = valor;
    if (chip) chip.setAttribute('aria-expanded', horaMenuAbierto ? 'true' : 'false');
  }

  function _pintarMenuHora() {
    const menu = document.getElementById('kAutoHoraMenu');
    const hora = document.getElementById('kAutoHora');
    if (!menu || !hora) return;
    const actual = (hora.value || '09:00');
    const slots = _horasDelPanel();
    let html = '<div class="kair-s323-horas">';
    slots.forEach(function (s) {
      const activa = (s === actual);
      html += '<button type="button" class="kair-s323-dd__option' +
        (activa ? ' kair-s323-dd__option--active' : '') +
        '" data-kair-hora="' + s + '" aria-pressed="' + (activa ? 'true' : 'false') + '">' + s + '</button>';
    });
    html += '</div>';
    menu.innerHTML = html;
  }

  function _centrarMenuHora() {
    const menu = document.getElementById('kAutoHoraMenu');
    if (!menu) return;
    const grid = menu.querySelector('.kair-s323-horas');
    const activa = grid ? grid.querySelector('.kair-s323-dd__option--active') : null;
    if (!grid || !activa) return;
    grid.scrollTop = Math.max(0, (activa.offsetTop - grid.offsetTop) -
      (grid.clientHeight / 2) + (activa.offsetHeight / 2));
  }

  function setupHoraVisual() {
    const hora = document.getElementById('kAutoHora');
    const chip = document.getElementById('kAutoHoraChip');
    const menu = document.getElementById('kAutoHoraMenu');
    const dd = document.getElementById('kAutoHoraDd');
    if (!hora || !chip || !menu || !dd) return;

    function abrirMenuHora() {
      if (horaMenuAbierto) return;
      _pintarMenuHora();
      menu.hidden = false;
      horaMenuAbierto = true;
      dd.classList.add('kair-s323-dd--open');
      chip.setAttribute('aria-expanded', 'true');
      _centrarMenuHora();
    }
    function cerrarMenuHora() {
      if (!horaMenuAbierto) return;
      menu.hidden = true;
      horaMenuAbierto = false;
      dd.classList.remove('kair-s323-dd--open');
      chip.setAttribute('aria-expanded', 'false');
    }

    chip.addEventListener('click', function (e) {
      if (e && e.stopPropagation) e.stopPropagation();
      if (horaMenuAbierto) cerrarMenuHora();
      else abrirMenuHora();
    });

    menu.addEventListener('click', function (e) {
      const b = e.target && e.target.closest ? e.target.closest('.kair-s323-dd__option') : null;
      if (!b) return;
      const valor = b.getAttribute('data-kair-hora');
      if (!valor) return;
      hora.value = valor;
      // El input escondido es el valor de verdad: se avisa con 'change' para
      // que el guardado y el resumen se enteren (sin tocar esa logica).
      try { hora.dispatchEvent(new Event('change')); } catch (e) { /* sin Event */ }
      // La rejilla se repinta con la hora nueva: el estado marcado tiene
      // que ser el de verdad aunque el menu este cerrado.
      _pintarMenuHora();
      cerrarMenuHora();
      _pintarHoraVisual();
    });

    // Un click afuera o el Escape cierran el menu.
    if (window.__kairS323HoraCerrar) {
      try {
        document.removeEventListener('click', window.__kairS323HoraCerrar, true);
        document.removeEventListener('keydown', window.__kairS323HoraCerrar, true);
      } catch (e) { /* la vieja ya no esta */ }
    }
    window.__kairS323HoraCerrar = function (e) {
      if (!horaMenuAbierto) return;
      if (e && e.type === 'click') {
        const cont = document.getElementById('kAutoHoraDd');
        if (cont && e.target && cont.contains(e.target)) return;
      } else if (e && e.type === 'keydown') {
        if (e.key !== 'Escape') return;
      }
      cerrarMenuHora();
    };
    document.addEventListener('click', window.__kairS323HoraCerrar, true);
    document.addEventListener('keydown', window.__kairS323HoraCerrar, true);

    _pintarHoraVisual();
  }

  function setupAuto() {
    const btn = document.getElementById('kAutoBtn');
    const gear = document.getElementById('kAutoGear');
    const activa = document.getElementById('kAutoActiva');
    const ventana = document.getElementById('kAutoVentana');
    const hora = document.getElementById('kAutoHora');
    const dias = document.getElementById('kAutoDias');
    const guardar = document.getElementById('kAutoGuardar');
    const ahora = document.getElementById('kAutoAhora');
    const estado = document.getElementById('kAutoEstado');

    function alternarConfigAuto() {
      autoEstado.abierto = !autoEstado.abierto;
      if (autoEstado.abierto) arlProgreso.detalleAbierto = false;
      pintarAuto();
    }

    if (btn) {
      btn.addEventListener('click', function () {
        // 📦1248: mientras corre la descarga de ESTA empresa, el clic abre el
        // detalle flotante. Nunca inicia una descarga.
        if (_progresoPropioVisible()) {
          arlProgreso.detalleAbierto = !arlProgreso.detalleAbierto;
          autoEstado.abierto = false;
          pintarAuto();
          return;
        }
        alternarConfigAuto();
      });
    }
    if (gear) {
      gear.addEventListener('click', function (e) {
        if (e && e.stopPropagation) e.stopPropagation();
        alternarConfigAuto();
      });
      gear.addEventListener('keydown', function (e) {
        if (!e || (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar')) return;
        if (e.preventDefault) e.preventDefault();
        if (e.stopPropagation) e.stopPropagation();
        alternarConfigAuto();
      });
    }
    if (activa) {
      activa.addEventListener('change', function () {
        autoEstado.activa = !!activa.checked;
        pintarAuto();
      });
    }
    if (ventana) {
      ventana.addEventListener('change', function () {
        autoEstado.mostrarVentana = !!ventana.checked;
        pintarAuto();
      });
    }
    if (hora) {
      hora.addEventListener('change', function () {
        autoEstado.hora = hora.value || '09:00';
        pintarAuto();
      });
    }
    setupHoraVisual();
    if (dias) {
      dias.addEventListener('click', function (e) {
        const b = e.target && e.target.closest ? e.target.closest('.kair-s323-auto-dia') : null;
        if (!b) return;
        const d = Number(b.getAttribute('data-dia'));
        const i = autoEstado.diasElegidos.indexOf(d);
        if (i >= 0) autoEstado.diasElegidos.splice(i, 1);
        else autoEstado.diasElegidos.push(d);
        autoEstado.diasElegidos.sort(function (x, y) { return x - y; });
        pintarAuto();
      });
    }
    if (guardar) {
      guardar.addEventListener('click', async function () {
        const ok = await guardarAuto();
        if (estado) {
          estado.textContent = ok
            ? 'Guardado. Quedó programado para ' + _diasLegibles(autoEstado.diasElegidos) + ' a las ' + (autoEstado.hora || '09:00') + '.'
            : 'No se pudo guardar. Probá de nuevo.';
        }
      });
    }
    if (ahora) {
      ahora.addEventListener('click', async function () {
        const api = arlApi();
        if (!api || !api.arlProgramacionCorrer) return;
        if (ahora.disabled) return;
        ahora.disabled = true;
        if (estado) estado.textContent = 'Descargando...';
        try {
          // Lo que se ve en el panel es lo que corre: la visibilidad de las
          // ventanas también se guarda antes de arrancar la descarga.
          await guardarAuto();
          const res = await api.arlProgramacionCorrer();
          if (res && res.success && res.data) {
            autoEstado.ultimaCorrida = res.data;
            if (estado) {
              estado.textContent = 'Listo: ' + res.data.ok + ' de ' + res.data.empresas + ' empresas.';
            }
          } else {
            const err = (res && res.error) || {};
            if (estado) estado.textContent = 'No se pudo descargar: ' + (err.message || 'revisá la ventana de la ARL');
          }
        } catch (e) {
          if (estado) estado.textContent = 'No se pudo descargar: ' + (e && e.message ? e.message : 'error desconocido');
        } finally {
          ahora.disabled = false;
          pintarAuto();
        }
      });
    }

    // La corrida automática avisa por su propio canal: el panel se entera
    // aunque el owner no esté mirando el 3.2.3 en ese momento.
    const api = arlApi();
    if (api && api.onArlProgramacion) {
      if (window.__kairS323AutoUnsubscribe) {
        try { window.__kairS323AutoUnsubscribe(); } catch (e) { /* la vieja ya no esta */ }
      }
      window.__kairS323AutoUnsubscribe = api.onArlProgramacion(function (corrida) {
        if (!corrida) return;
        autoEstado.ultimaCorrida = corrida;
        pintarAuto();
        cargarAuto();
      });
    }

    cargarAuto();
  }

  /* ==========================================================
     INIT
     ========================================================== */
  function init() {
    // Una sola escucha de resize por módulo: si el script se vuelve a ejecutar al
    // reabrir la pantalla, el handler de la carga anterior se retira (su estado
    // (tState) es viejo y pisaría el render nuevo).
    window.__kairS323Sesion = _sesion;
    if (window.__kairS323Resize) window.removeEventListener('resize', window.__kairS323Resize);
    window.__kairS323Resize = alRedimensionar;
    window.addEventListener('resize', window.__kairS323Resize);

    bindTableEvents();
    bindDashEvents();
    bindTabs();
    bindModal();
    setupArlModal();
    escucharEstadoArl();
    escucharProgresoArl();
    refrescarEstadoArl();
    setupAuto();

    const backBtn = document.getElementById('kBtnBack');
    if (backBtn) backBtn.addEventListener('click', () => {
      window.parent.postMessage({ type: 'back-to-module-request' }, '*');
    });

    const refreshBtn = document.getElementById('kBtnRefresh');
    if (refreshBtn) refreshBtn.addEventListener('click', () => {
      tState.search = '';
      tState.filters = { anio: '', severidad: '', evento: '', ciudad: '' };
      tState.page = 1;
      const si = document.getElementById('kSearchInput');
      if (si) si.value = '';
      cargarDatosEmpresa();
    });

    const csvBtn = document.getElementById('kBtnExportCsv');
    if (csvBtn) csvBtn.addEventListener('click', exportCsv);

    const printBtn = document.getElementById('kBtnPrintDash');
    if (printBtn) printBtn.addEventListener('click', () => window.print());

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') closeModal();
      if ((e.ctrlKey || e.metaKey) && e.key === 'p') {
        const tablero = document.getElementById('panelTablero');
        if (tablero && tablero.classList.contains('active')) {
          e.preventDefault();
          window.print();
        }
      }
    });

    sincronizarPageSize();   // la primera pintura ya sale con el tamaño correcto
    cargarDatosEmpresa();
    // 📦1254: la última descarga/automatización de esta empresa, si existe.
    cargarUltimaDescarga();
    consultarVentanaMaximizada(); // en pantallas chicas maximizadas manda el estado real de la ventana
  }

  init();

  /* ==========================================================
     API PÚBLICA (para coordinación con gestion-salud-home.js)
     ========================================================== */
  window.kairRegistroEstadistico = {
    refresh: cargarDatosEmpresa,
    getCount: () => DATA.length,
    getCompany: () => moduleState.companyName,
    isEmpty: () => moduleState.isEmpty,
  };

})();
