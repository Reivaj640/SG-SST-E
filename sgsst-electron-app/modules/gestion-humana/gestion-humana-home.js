// modules/gestion-humana/gestion-humana-home.js
// 📦811 · Módulo "Gestión Humana" — Shell + Home MIGRACIÓN PREMIUM (v0.3.0).
//
// Shell: header premium (badge SVG + título + subtítulo con empresa) + tabs
//        horizontales con iconos SVG inline (adiós Font Awesome en el shell)
//        + contenido. CSS en `gestion-humana-home.css`; HTML en
//        `gestion-humana-home.html` (fetch con fallback inline, DEBEN coincidir).
// Home (Resumen): hero + 3 métricas + grid de las 9 áreas (navegación interna).
// Las vistas de trabajo (Base de Personal, Contratación, etc.) se montan como
// siempre con _mountExistingView — sin cambios de IPC ni de contratos.

// 📦811 · Iconos del shell = SVG inline (estilo Lucide, stroke currentColor).
// El shell YA NO usa Font Awesome (las vistas sí, hasta su propia migración).
var GESTION_HUMANA_NAV = [
  { id: 'home',          label: 'Resumen',          shortLabel: 'Resumen',     icon: 'grid',       group: 'Principal' },
  { id: 'dashboard',     label: 'Dashboard',        shortLabel: 'Dashboard',   icon: 'chart',      group: 'Gestión' },
  { id: 'contratacion',  label: 'Contratación',     shortLabel: 'Contratación', icon: 'userplus',  group: 'Gestión' },
  { id: 'carpetas',      label: 'Carpetas',         shortLabel: 'Carpetas',     icon: 'folder',    group: 'Documentos' },
  { id: 'firma-electronica', label: 'Firma electrónica', shortLabel: 'Firma electr.', icon: 'filepen', group: 'Documentos' },
  // 📦1042 · Los anexos (Anexo de Encargo y de Nube) NO viven acá: son una
  // gestión de K+AIR (credencial administrativa), no de personal. Se
  // gestionan por empresa desde Configuración → Gestión de Empresas →
  // "Configurar Firma Electrónica", al final del modal.
  { id: 'afiliaciones',  label: 'Afiliaciones',     shortLabel: 'Afiliaciones', icon: 'shield',    group: 'Gestión' },
  { id: 'personal',      label: 'Base de Personal', shortLabel: 'B. Pers.',    icon: 'users',      group: 'Gestión' },
  { id: 'vacaciones',    label: 'Vacaciones',       shortLabel: 'Vacaciones',  icon: 'umbrella',   group: 'Gestión' },
  { id: 'permisos',      label: 'Permisos y Estados', shortLabel: 'P. y Est.', icon: 'filemed',    group: 'Gestión' },
  { id: 'comunicacion',  label: 'Comunicación',     shortLabel: 'Comunicación', icon: 'megaphone', group: 'Colaboración' }
];

// Diccionario de SVG (24×24, stroke-based)
var GH_SVG = {
  grid:      '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  chart:     '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M7 14l4-4 4 3 5-6"/><circle cx="20" cy="7" r="0.6"/>',
  userplus:  '<circle cx="10" cy="7" r="3.5"/><path d="M3.5 20c0-3.6 2.9-5.5 6.5-5.5s6.5 1.9 6.5 5.5"/><path d="M18.5 8v5M16 10.5h5"/>',
  folder:    '<path d="M3.5 6.5a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
  filepen:   '<path d="M6 3.5h7L19 9v11a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 20V5A1.5 1.5 0 0 1 6 3.5z"/><path d="M13 3.5V9h6"/><path d="M9.3 16.8 14.8 11l1.7 1.7-5.5 5.8-2.4.6z"/>',
  shield:    '<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/>',
  users:     '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19.5c0-3.3 2.7-5 5.5-5s5.5 1.7 5.5 5"/><circle cx="17" cy="9.5" r="2.6"/><path d="M15.8 14.7c2.6.3 4.7 1.9 4.7 4.3"/>',
  umbrella:  '<path d="M12 3C7 3 3.5 7 3.5 11.5h17C20.5 7 17 3 12 3z"/><path d="M12 11.5V18a2 2 0 0 0 4 0"/><path d="M12 3V1.8"/>',
  filemed:   '<path d="M6 3.5h7L19 9v11a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 20V5A1.5 1.5 0 0 1 6 3.5z"/><path d="M13 3.5V9h6"/><path d="M12 12v5M9.5 14.5h5"/>',
  megaphone: '<path d="M4 10v4a1 1 0 0 0 1 1h2l5 4V7L7 9H5a1 1 0 0 0-1 1z"/><path d="M16.2 9.8a3.5 3.5 0 0 1 0 4.4"/><path d="M18.8 7.5a7 7 0 0 1 0 9"/>',
  bell:      '<path d="M6 9.5a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7"/><path d="M10 20a2.2 2.2 0 0 0 4 0"/>',
  chevron:   '<path d="M9 6l6 6-6 6"/>',
  pulse:     '<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>',
  checkflag: '<path d="M5 21V4"/><path d="M5 4.7C7.5 3 10 3 12 4.7s4.5 1.7 7 0V13c-2.5 1.7-5 1.7-7 0S7.5 11.7 5 13"/>'
};

function ghSvg(name, cls) {
  return '<svg class="' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (GH_SVG[name] || '') + '</svg>';
}

var GESTION_HUMANA_TITLES = {
  home:         { title: 'Resumen',          subtitle: 'Vista general del módulo de Gestión Humana' },
  dashboard:    { title: 'Dashboard',        subtitle: 'KPIs, distribuciones y acceso rápido' },
  personal:     { title: 'Base de Personal', subtitle: 'Listado y gestión de trabajadores' },
  contratacion: { title: 'Contratación',     subtitle: 'Pipeline de onboarding de 6 pasos' },
  vacaciones:   { title: 'Vacaciones',       subtitle: 'Programación, aprobaciones y notificaciones' },
  permisos:     { title: 'Permisos y Estados', subtitle: 'Incapacidades, maternidad, luto y permisos diversos' },
  afiliaciones: { title: 'Afiliaciones',     subtitle: 'EPS, Pensión, ARL y Caja de Compensación' },
  'firma-electronica': { title: 'Firma electrónica', subtitle: 'Centro de control del proceso documental y firma electrónica' },
  // 📦1042 · La vista del operador de los anexos se fue de este modulo: vive
  // en Configuración, por empresa. Ver el nav de arriba.
  carpetas:     { title: 'Carpetas',          subtitle: 'Archivo digital por trabajador' },
  comunicacion: { title: 'Comunicación',     subtitle: 'Anuncios y mensajes oficiales' }
};

class GestionHumanaHome {
  constructor(container, moduleName, submodules, companyName) {
    this.container = container;
    this.moduleName = moduleName;
    this.submodules = submodules || [];
    this.currentCompany = companyName || null;
    this.companyName = this.currentCompany;
    this.currentView = 'home';
    this.viewInstance = null;
    this.shellEl = null;
    this.contentEl = null;
    this.kpis = {
      personalActivos: null,
      personalTotal: null,
      contratacionesEnProceso: null,
      contratacionesTotal: null,
      completados: null,
      cancelados: null
    };
  }

  // === HELPERS ===
  _getCurrentCompany() {
    if (window.currentCompany && window.currentCompany !== 'default_company') return window.currentCompany;
    if (window.rendererState && window.rendererState.selectedCompany) return window.rendererState.selectedCompany;
    if (window.currentModule && window.currentModule.company) return window.currentModule.company;
    var el = document.getElementById('company-name');
    if (el && el.textContent && el.textContent !== 'Empresa') return el.textContent.trim();
    return 'default_company';
  }

  _fmt(n) {
    if (n == null) return '—';
    return new Intl.NumberFormat('es-CO').format(n);
  }

  _getCurrentTitle() {
    return GESTION_HUMANA_TITLES[this.currentView] || GESTION_HUMANA_TITLES.home;
  }

  _cleanupView() {
    if (this.viewInstance && typeof this.viewInstance.destroy === 'function') {
      try { this.viewInstance.destroy(); } catch (_) { /* noop */ }
    }
    this.viewInstance = null;
    if (this._navHandler) {
      window.removeEventListener('gh-shell-navigate', this._navHandler);
      this._navHandler = null;
    }
  }

  // 📦811 · Header: subtítulo dinámico con la empresa (antes venía quemado "TEMPOACTIVA EST S.A.S.")
  _updateSubtitle() {
    var el = this.container.querySelector('#gh-subtitle');
    if (!el) return;
    var empresa = this.companyName && this.companyName !== 'default_company' ? this.companyName : null;
    el.textContent = 'Sistema de Gestión de Personal' + (empresa ? ' — ' + empresa : '');
  }

  // 📦817 · Header pill "Empresa activa": nombre dinámico de la empresa
  _updateCompanyPill() {
    var nameEl = this.container.querySelector('#gh-company-name');
    if (!nameEl) return;
    var empresa = this.companyName && this.companyName !== 'default_company' ? this.companyName : null;
    nameEl.textContent = empresa || 'Sin empresa';
    nameEl.title = empresa || 'Sin empresa seleccionada';
  }

  // === DATA ===
  async _loadKpis() {
    if (!window.electronAPI || !window.electronAPI.ghListPersonal) return;
    var companyName = this.currentCompany;
    if (!companyName || companyName === 'default_company') return;
    try {
      var r1 = await window.electronAPI.ghListPersonal({ companyName: companyName });
      if (r1 && r1.success) {
        this.kpis.personalTotal = r1.data.count;
        this.kpis.personalActivos = r1.data.personales.filter(function (p) { return p.estado === 'activo'; }).length;
      }
      var r2 = await window.electronAPI.ghListContrataciones({ companyName: companyName });
      if (r2 && r2.success) {
        this.kpis.contratacionesTotal = r2.data.count;
        this.kpis.contratacionesEnProceso = r2.data.contrataciones.filter(function (c) { return c.estado === 'en_proceso'; }).length;
        this.kpis.completados = r2.data.contrataciones.filter(function (c) { return c.estado === 'completado'; }).length;
        this.kpis.cancelados = r2.data.contrataciones.filter(function (c) { return c.estado === 'cancelado'; }).length;
        // 📦1132 · La lista completa se guarda para armar las curvas de 12 meses
        // (el home ya cargaba TODO el pipeline: no hace falta tocar el backend).
        this.kpis.contratacionesLista = r2.data.contrataciones || [];
      }
    } catch (e) {
      console.warn('[GestionHumanaHome] Error cargando KPIs:', e.message);
    }
  }

  // === RENDER ===
  async render() {
    this._cleanupView();
    console.log('🏢 [GestionHumanaHome] Renderizando view=' + this.currentView + ' company=' + this.companyName);

    await this._loadKpis();

    // Cargar HTML del shell via fetch (cached después de la primera carga)
    if (!this._shellHtml) {
      this._shellHtml = await this._fetchShellHtml();
    }

    // 📦714 · Limpiar estilos del container padre (#content-area tiene padding,
    // border-radius y box-shadow que interfieren con el layout del shell).
    // Aplicar en CADA render (idempotente, no causa daño).
    this.container.style.padding = '0';
    this.container.style.background = 'transparent';
    this.container.style.borderRadius = '0';
    this.container.style.boxShadow = 'none';
    this.container.style.overflow = 'hidden';
    this.container.style.position = 'relative';

    // 📦719 · Prevenir scroll del container padre (#main-content tiene
    // overflow-y: auto que hace scroll cuando el shell es más alto que el viewport).
    // Guardamos el valor original para restaurarlo en destroy().
    if (!this._prevBodyOverflow) {
      this._prevBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }

    // Inyectar el HTML en el container
    this.container.innerHTML = this._shellHtml;
    // Aislar el shell y el content
    this.shellEl = this.container.querySelector('.gh-shell');
    this.contentEl = this.container.querySelector('.gh-content');
    this._tabsEl = this.container.querySelector('.gh-tabs');

    // Wire tabs
    this._renderTabs();
    this._wireResizeTabs();

    // Wire shell navigation event (quick access cards en DashboardComponent)
    var self = this;
    if (!this._navHandler) {
      this._navHandler = function (e) {
        if (e && e.detail && e.detail.view && e.detail.view !== self.currentView) {
          self.currentView = e.detail.view;
          self.render();
        }
      };
      window.addEventListener('gh-shell-navigate', this._navHandler);
    }

    // 📦811 · Subtítulo con la empresa activa
    this._updateSubtitle();
    // 📦817 · Pill "Empresa activa" en el header
    this._updateCompanyPill();

    // Render view in content
    this._renderViewInto(this.contentEl);
  }

  async _fetchShellHtml() {
    // Intentar fetch al HTML; fallback inline si falla
    try {
      var r = await fetch('modules/gestion-humana/gestion-humana-home.html');
      if (r.ok) {
        return await r.text();
      }
    } catch (e) {
      console.warn('[GestionHumanaHome] fetch HTML falló, usando fallback inline:', e.message);
    }
    // Fallback: HTML inline (debe coincidir con gestion-humana-home.html)
    return '<div class="gh-shell" id="gh-shell">' +
      '<header class="gh-header">' +
        '<nav class="gh-breadcrumb" aria-label="Ruta de navegación">' +
          '<span>Inicio</span><span class="gh-breadcrumb__sep">›</span>' +
          '<span>Gestión</span><span class="gh-breadcrumb__sep">›</span>' +
          '<span class="gh-breadcrumb__current">Gestión Humana</span>' +
        '</nav>' +
        '<div class="gh-header__row">' +
          '<div class="gh-header__left">' +
            '<div class="gh-header__id">' +
              '<span class="gh-header__badge" aria-hidden="true">' + ghSvg('users') + '</span>' +
              '<div class="gh-header__text">' +
                '<h1 class="gh-header__title">Gestión Humana</h1>' +
                '<p class="gh-header__subtitle" id="gh-subtitle">Sistema de Gestión de Personal</p>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="gh-header__right">' +
            '<span class="gh-pill" id="gh-company-pill" aria-live="polite">' +
              '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9l9-6 9 6"/><path d="M5 10v9a1 1 0 0 0 1 1h4v-6h6v6h4a1 1 0 0 0 1-1v-9"/></svg>' +
              '<span>Empresa activa: <strong id="gh-company-name">—</strong></span>' +
            '</span>' +
          '</div>' +
        '</div>' +
      '</header>' +
      '<nav class="gh-tabs" id="gh-tabs" role="tablist" aria-label="Secciones de Gestión Humana"></nav>' +
      '<main class="gh-content" id="gh-content"></main>' +
    '</div>';
  }

  _renderTabs() {
    if (!this._tabsEl) return;
    var self = this;
    this._tabsEl.innerHTML = '';

    // 📦716 · Modo ventana: < 1200px → solo shortLabel sin iconos
    //      Modo maximizado: ≥ 1200px → icono + label completo
    var expanded = window.innerWidth >= 1200;

    GESTION_HUMANA_NAV.forEach(function (item) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gh-tab' + (item.id === self.currentView ? ' gh-tab--active' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', item.id === self.currentView ? 'true' : 'false');
      btn.setAttribute('title', item.label);
      if (expanded) {
        // Maximizado: icono SVG + label completo
        btn.innerHTML =
          '<span class="gh-tab__icon">' + ghSvg(item.icon) + '</span>' +
          '<span>' + item.label + '</span>';
      } else {
        // Modo ventana: solo shortLabel (abreviado) sin iconos
        var text = item.shortLabel || item.label;
        btn.innerHTML = '<span>' + text + '</span>';
      }
      btn.onclick = function () {
        if (item.id !== self.currentView) {
          self.currentView = item.id;
          self.render();
        }
      };
      this._tabsEl.appendChild(btn);
    }.bind(this));
  }

  // 📦716 · Escuchar cambios de tamaño de ventana para re-renderizar tabs
  _wireResizeTabs() {
    if (this._resizeTabsHandler) return;
    var self = this;
    var lastExpanded = window.innerWidth >= 1200;
    this._resizeTabsHandler = function () {
      var expanded = window.innerWidth >= 1200;
      if (expanded !== lastExpanded) {
        lastExpanded = expanded;
        self._renderTabs();
      }
    };
    window.addEventListener('resize', this._resizeTabsHandler);
  }

  // === VIEW DISPATCH ===
  _renderViewInto(content) {
    if (!content) {
      console.error('[GestionHumanaHome] _renderViewInto: content es null');
      return;
    }
    switch (this.currentView) {
      case 'home':
        this._renderHomeView(content);
        break;
      case 'dashboard':
        this._mountExistingView(content, 'DashboardComponent', 'Dashboard');
        break;
      case 'personal':
        this._mountExistingView(content, 'BasePersonalComponent', 'Base de Personal');
        break;
      case 'contratacion':
        this._mountExistingView(content, 'ContratacionComponent', 'Contratación');
        break;
      case 'vacaciones':
        this._mountExistingView(content, 'VacacionesComponent', 'Vacaciones');
        break;
      case 'permisos':
        this._mountExistingView(content, 'PermisosComponent', 'Permisos y Estados');
        break;
      case 'afiliaciones':
        this._mountExistingView(content, 'AfiliacionesComponent', 'Afiliaciones');
        break;
      case 'firma-electronica':
        this._mountExistingView(content, 'FirmaElectronicaComponent', 'Firma electrónica');
        break;
      // 📦1042 · Los anexos se gestionan por empresa desde Configuración
      // (modal "Configurar Firma Electrónica"), no desde este módulo.
      case 'comunicacion':
        this._mountExistingView(content, 'ComunicacionComponent', 'Comunicación');
        break;
      case 'carpetas':
        this._mountExistingView(content, 'CarpetasComponent', 'Carpetas');
        break;
      default:
        this._renderPlaceholder(content, this.currentView);
        break;
    }
  }

  _mountExistingView(content, className, subName) {
    if (typeof window[className] !== 'function') {
      this._renderMissingComponent(content, className);
      return;
    }
    try {
      this.viewInstance = new window[className](
        content,
        this.companyName,
        'Gestión Humana',
        subName,
        function () { self.currentView = 'home'; self.render(); }
      );
      var self = this;
      if (typeof this.viewInstance.render === 'function') {
        this.viewInstance.render();
      } else if (typeof this.viewInstance.show === 'function') {
        this.viewInstance.show();
      }
    } catch (e) {
      console.error('[GestionHumanaHome] Error montando ' + className + ':', e);
      this._renderMissingComponent(content, className, e.message);
    }
  }

  _renderMissingComponent(content, className, err) {
    content.innerHTML =
      '<div style="background: var(--widget-bg-color); border:1px solid #f5c6cb; border-radius:0.5rem; padding:1.5rem; color: var(--danger-color);">' +
        '<h3 style="margin:0 0 0.5rem;">⚠️ No se pudo cargar <code>' + className + '</code></h3>' +
        (err ? '<p style="margin:0; font-size:0.875rem;">' + err + '</p>' : '<p style="margin:0; font-size:0.875rem;">Verifica que el script esté cargado en <code>index.html</code>.</p>') +
      '</div>';
  }

  // === VIEWS ===
  // 📦811 · Home premium: hero (headline + big stat) + 3 métricas + grid de áreas.
  // Los datos siguen saliendo de _loadKpis() (mismo backend gh:*, sin tocar IPC).
  _renderHomeView(content) {
    var self = this;
    content.innerHTML = '';

    var scrollWrap = document.createElement('div');
    scrollWrap.className = 'gh-home-scroll';

    // 📦818 · Row hero + 3 metrics en una sola fila (4 columnas cuando hay ancho).
    // Antes el hero iba full-width y las metrics abajo en otra fila.
    var heroRow = document.createElement('div');
    heroRow.className = 'gh-hero-row';

    // ── HERO ──
    var empresa = this.companyName && this.companyName !== 'default_company' ? this.companyName : 'tu empresa';
    var hero = document.createElement('section');
    hero.className = 'gh-hero';
    // 📦818-fix · Subtítulo removido: el título "Talento humano bajo control" ya dice
    // lo esencial; el hero debe quedar compacto para caber en 1/4 del row.
    hero.innerHTML =
      '<div class="gh-hero__main">' +
        '<span class="gh-hero__eyebrow">Resumen del módulo</span>' +
        '<h2 class="gh-hero__title">Talento humano bajo control</h2>' +
      '</div>' +
      '<div class="gh-hero__stat">' +
        '<span class="gh-hero__value">' + this._fmt(this.kpis.personalActivos) + '</span>' +
        '<span class="gh-hero__label">trabajadores activos</span>' +
        '<span class="gh-hero__foot">de ' + this._fmt(this.kpis.personalTotal) + ' registrados</span>' +
      '</div>';
    heroRow.appendChild(hero);

    // ── MÉTRICAS ──
    // 📦1132 · Las 3 metricas pasan a "card dentro de card": la EXTERNA toma
    // el tono suave (--bg-color) y envuelve a la INTERNA (clara,
    // --widget-bg-color), que lleva rotulo, valor + chip, bajada y curva.
    // El pie vive en la externa, FUERA de la interna, y es el BOTON (la
    // tarjeta NO es boton: el pie es el boton).
    var metrics = document.createElement('div');
    metrics.className = 'gh-metrics';

    var listaCt = this.kpis.contratacionesLista || [];
    var totalCt = this.kpis.contratacionesTotal || 0;
    var enProceso = this.kpis.contratacionesEnProceso || 0;
    var completados = this.kpis.completados || 0;
    var cancelados = this.kpis.cancelados || 0;
    var hayDatos = totalCt > 0;

    // 📦1132 · El chip dice LO QUE FALTA (o lo que hay) y su tono lo pone el
    // DATO, no la tarjeta: 0 cancelados no es una alarma y 0 en proceso es
    // "Al dia". Sin contrataciones no hay dato: "Sin datos" en gris.
    var chipEnProceso = !hayDatos ? ['slate', 'Sin datos']
      : (enProceso > 0 ? ['warn', enProceso + ' por cerrar'] : ['ok', 'Al día']);
    var chipCompletados = !hayDatos ? ['slate', 'Sin datos']
      : (completados > 0 ? ['ok', completados + ' finalizados'] : ['slate', 'Ninguno finalizado']);
    var chipCancelados = !hayDatos ? ['slate', 'Sin datos']
      : (cancelados > 0 ? ['danger', cancelados + ' descartados'] : ['slate', 'Sin descartes']);

    // 1. Contrataciones en proceso
    metrics.appendChild(this._renderMetricV2({
      clave: 'enproceso',
      label: 'Contrataciones en proceso',
      value: enProceso,
      total: totalCt,
      sub: 'Por mes de inicio',
      chipTone: chipEnProceso[0],
      chipTexto: chipEnProceso[1],
      // La curva: cuando empezo cada proceso que sigue en curso.
      serie: this._serie12MesesGh(listaCt, 'en_proceso', function (c) { return c.memoFecha || c.createdAt; }),
      pieTexto: 'Ver el pipeline',
      vista: 'contratacion'
    }));
    // 2. Onboarding completados
    metrics.appendChild(this._renderMetricV2({
      clave: 'completados',
      label: 'Onboarding completados',
      value: completados,
      total: totalCt,
      sub: 'Por mes de finalización',
      chipTone: chipCompletados[0],
      chipTexto: chipCompletados[1],
      // La curva: cuando se activo (paso 6) cada proceso.
      serie: this._serie12MesesGh(listaCt, 'completado', function (c) { return c.s400Fecha || c.updatedAt; }),
      pieTexto: 'Ver los completados',
      vista: 'contratacion'
    }));
    // 3. Procesos cancelados
    metrics.appendChild(this._renderMetricV2({
      clave: 'cancelados',
      label: 'Procesos cancelados',
      value: cancelados,
      total: totalCt,
      sub: 'Por mes de descarte',
      chipTone: chipCancelados[0],
      chipTexto: chipCancelados[1],
      // La curva: cuando se descarto cada convocatoria (updated_at).
      serie: this._serie12MesesGh(listaCt, 'cancelado', function (c) { return c.updatedAt; }),
      // La vista de Contratacion NO lista los cancelados: el pie no promete
      // mostrarlos, solo abre la vista del pipeline.
      pieTexto: 'Ver Contratación',
      vista: 'contratacion'
    }));
    scrollWrap.appendChild(metrics);
    heroRow.appendChild(metrics);
    scrollWrap.appendChild(heroRow);
    // ── GRID DE ÁREAS ──
    var head = document.createElement('div');
    head.className = 'gh-modwrap__head';
    head.innerHTML = '<h3>Áreas del módulo</h3><span class="gh-modwrap__count">9 vistas</span>';
    scrollWrap.appendChild(head);

    var grid = document.createElement('div');
    grid.className = 'gh-modules';

    var CARDS = [
      { view: 'dashboard', icon: 'chart', accent: '#7c3aed', tint: 'rgba(124,58,237,.12)',
        title: 'Dashboard', sub: 'Vista general',
        desc: 'KPIs del módulo, distribuciones por sede, género, cargo y nivel educativo, y acceso rápido a lo más usado.' },
      { view: 'personal', icon: 'users', accent: '#2057b8', tint: 'rgba(32,87,184,.12)',
        title: 'Base de Personal', sub: 'Trabajadores',
        desc: 'Listado de trabajadores activos e inactivos con búsqueda, filtros y gestión completa: contacto, contrato, seguridad social y datos bancarios.',
        chips: [
          { label: 'Activos', value: this.kpis.personalActivos },
          { label: 'Total', value: this.kpis.personalTotal }
        ] },
      { view: 'contratacion', icon: 'userplus', accent: '#0d9488', tint: 'rgba(13,148,136,.12)',
        title: 'Contratación', sub: 'Pipeline de onboarding',
        desc: 'Pipeline de 6 pasos para nuevos aspirantes: memo, contacto, exámenes, firma de documentos, afiliaciones y activación.',
        chips: [
          { label: 'En proceso', value: this.kpis.contratacionesEnProceso },
          { label: 'Completados', value: this.kpis.completados }
        ] },
      { view: 'carpetas', icon: 'folder', accent: '#16a34a', tint: 'rgba(22,163,74,.12)',
        title: 'Carpetas', sub: 'Archivo digital',
        desc: 'Expediente digital por trabajador con categorías de documentos, estados de completitud y subida directa de archivos.' },
      { view: 'firma-electronica', icon: 'filepen', accent: '#d97706', tint: 'rgba(217,119,6,.12)',
        title: 'Firma electrónica', sub: 'Centro de control',
        desc: 'Vista unificada del proceso de firma por trabajador: estados agregados, buscador por solicitud y expediente con trazabilidad.' },
      // 📦1042 · Los anexos (Anexo de Encargo y de Nube) NO van en el home
      // de este módulo: se gestionan por empresa desde Configuración.
      { view: 'afiliaciones', icon: 'shield', accent: '#0891b2', tint: 'rgba(8,145,178,.12)',
        title: 'Afiliaciones', sub: 'Seguridad social',
        desc: 'Estado 4/4 de cada trabajador: EPS, Fondo de Pensión, ARL y Caja de Compensación, con búsqueda por nombre o cédula.' },
      { view: 'vacaciones', icon: 'umbrella', accent: '#ea580c', tint: 'rgba(234,88,12,.12)',
        title: 'Vacaciones', sub: 'Programación y aprobaciones',
        desc: 'Solicitudes, aprobaciones y programación con flujo mensual: solicitada, aprobada, rechazada y disfrutada.' },
      { view: 'permisos', icon: 'filemed', accent: '#be123c', tint: 'rgba(190,18,60,.10)',
        title: 'Permisos y Estados', sub: 'Incapacidades, maternidad, luto',
        desc: 'Registro y seguimiento de permisos (incapacidad, maternidad, paternidad, luto, citas médicas, calamidad) con finalización y prórroga.' },
      { view: 'comunicacion', icon: 'megaphone', accent: '#a16207', tint: 'rgba(161,98,7,.12)',
        title: 'Comunicación', sub: 'Anuncios y mensajes',
        desc: 'Tablón de anuncios oficiales (info, urgente, mantenimiento, evento) y mensajes directos entre trabajadores.' }
    ];
    CARDS.forEach(function (c) { grid.appendChild(self._renderModCard(c)); });
    scrollWrap.appendChild(grid);

    content.appendChild(scrollWrap);
  }

  // 📦1132 · El mes de un hecho. La fecha local (YYYY-MM-DD) se LEE DEL
  // TEXTO: `new Date('2026-12-01')` se parsea como UTC y el dia 1 se
  // correria al mes anterior (trampa 268). Las marcas con hora (created_at /
  // updated_at, en UTC) si se pasan a la fecha local.
  _mesDeGh(fecha) {
    if (!fecha) return '';
    var s = String(fecha).trim();
    if (!s) return '';
    if (s.length > 10 && s.charAt(10) === 'T') {
      var d = new Date(s);
      if (isNaN(d.getTime())) return '';
      return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2);
    }
    return s.length >= 7 ? s.slice(0, 7) : '';
  }

  // 📦1132 · La curva de cada card es la EVOLUCION de los ultimos 12 meses:
  // en un HOME la curva NO es un desglose que sume el numero de la card
  // (trampa 269). El indice 11 es el mes en curso y el 0, hace 11 meses.
  _serie12MesesGh(contrataciones, estado, fechaDe) {
    var self = this;
    var hoy = new Date();
    var y0 = hoy.getFullYear(), m0 = hoy.getMonth();
    var claves = [], cuenta = {};
    for (var i = 11; i >= 0; i--) {
      var mm = m0 - i;
      var y = y0 + Math.floor(mm / 12);
      var m = ((mm % 12) + 12) % 12;
      var k = y + '-' + ('0' + (m + 1)).slice(-2);
      claves.push(k);
      cuenta[k] = 0;
    }
    (contrataciones || []).forEach(function (c) {
      if (!c || c.estado !== estado) return;
      var k = self._mesDeGh(fechaDe(c));
      if (k && cuenta.hasOwnProperty(k)) cuenta[k]++;
    });
    return claves.map(function (k) { return cuenta[k]; });
  }

  // 📦1132 · Card v2: card dentro de card. La EXTERNA (tono suave) envuelve
  // a la INTERNA (clara), que lleva rotulo, valor + chip, bajada y curva. El
  // pie vive en la externa, FUERA de la interna, y es el BOTON.
  _renderMetricV2(m) {
    var self = this;
    var el = document.createElement('article');
    el.className = 'gh-metric gh-metric--v2 gh-metric--' + (m.chipTone || 'ok');
    el.setAttribute('data-gh-metric', m.clave);

    var numStr = this._fmt(m.value);
    var fracStr = (typeof m.total === 'number' && m.total > 0)
      ? '<small class="gh-metric__total">/' + this._fmt(m.total) + '</small>' : '';

    el.innerHTML =
      '<div class="gh-metric__inner">' +
        '<span class="gh-metric__label">' + m.label + '</span>' +
        '<div class="gh-metric__top">' +
          '<span class="gh-metric__value">' + numStr + fracStr + '</span>' +
          '<span class="gh-metric__chip gh-metric__chip--' + (m.chipTone || 'ok') + '">' + m.chipTexto + '</span>' +
        '</div>' +
        '<p class="gh-metric__sub">' + m.sub + '</p>' +
        '<div class="gh-metric__spark">' + this._buildSparkGh(m.serie, m.clave) + '</div>' +
      '</div>' +
      '<button type="button" class="gh-metric__foot" data-gh-foot="' + m.clave + '">' +
        '<span data-gh-foot-text="' + m.clave + '">' + m.pieTexto + '</span>' +
        '<span class="gh-metric__foot__arrow" aria-hidden="true">&rarr;</span>' +
      '</button>';

    var pie = el.querySelector('[data-gh-foot]');
    if (pie) {
      pie.addEventListener('click', function () {
        if (self.currentView !== m.vista) {
          self.currentView = m.vista;
          self.render();
        }
      });
    }
    return el;
  }

  // 📦1132 · Curva de los ultimos 12 meses. SVG nativo (design_system 5.8):
  // viewBox fijo (200x34) y el CSS pone width:100% + height:auto, asi la
  // curva llena el ancho sin deformarse. Sin dato NO hay curva: se dibuja
  // la linea de puntos, nunca un 0 inventado.
  _buildSparkGh(serie, id) {
    var W = 200, H = 34, PADX = 4, PADY = 5;
    var baseY = H - PADY;
    var vals = [];
    for (var i = 0; i < 12; i++) {
      var v = Number(serie && serie[i]);
      vals.push(isFinite(v) && v > 0 ? v : 0);
    }
    var max = Math.max.apply(null, vals);
    var uid = 'spk-gh-' + String(id || 'k').toLowerCase().replace(/[^a-z0-9]+/g, '-');

    if (max <= 0) {
      return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="gh-metric__spark__svg" aria-hidden="true">' +
        '<line x1="0" y1="' + baseY + '" x2="' + W + '" y2="' + baseY + '" ' +
        'stroke="var(--border-color)" stroke-width="1.5" stroke-dasharray="3 4" />' +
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

    return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="gh-metric__spark__svg" aria-hidden="true">' +
      '<defs><linearGradient id="' + uid + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="currentColor" stop-opacity="0.22" />' +
      '<stop offset="100%" stop-color="currentColor" stop-opacity="0" />' +
      '</linearGradient></defs>' +
      '<path class="gh-metric__spark__area" d="' + area + '" fill="url(#' + uid + ')" />' +
      '<path class="gh-metric__spark__line" d="' + d + '" fill="none" stroke="currentColor" stroke-width="2" ' +
      'stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" />' +
      '<line class="gh-metric__spark__guide" x1="' + last.x.toFixed(1) + '" y1="0" x2="' + last.x.toFixed(1) + '" y2="' + last.y.toFixed(1) + '" ' +
      'stroke="currentColor" stroke-width="1" stroke-dasharray="2 3" opacity="0.35" />' +
      '<circle class="gh-metric__spark__halo" cx="' + last.x.toFixed(1) + '" cy="' + last.y.toFixed(1) + '" r="6" ' +
      'fill="currentColor" opacity="0.16" />' +
      '<circle class="gh-metric__spark__dot" cx="' + last.x.toFixed(1) + '" cy="' + last.y.toFixed(1) + '" r="3.2" ' +
      'fill="currentColor" />' +
      '</svg>';
  }
  _renderModCard(o) {
    var self = this;
    var card = document.createElement('button');
    card.type = 'button';
    card.className = 'gh-mod';
    card.style.setProperty('--gh-mod-accent', o.accent);
    card.style.setProperty('--gh-mod-tint', o.tint);

    var chips = '';
    if (o.chips && o.chips.length) {
      chips = '<span class="gh-mod__chips">' + o.chips.map(function (c) {
        return '<span class="gh-mod__chip">' + c.label + ' <strong>' + self._fmt(c.value) + '</strong></span>';
      }).join('') + '</span>';
    }

    card.innerHTML =
      '<span class="gh-mod__tile">' + ghSvg(o.icon) + '</span>' +
      '<span class="gh-mod__body">' +
        '<span class="gh-mod__title">' + o.title + '</span>' +
        '<span class="gh-mod__sub">' + o.sub + '</span>' +
        '<span class="gh-mod__desc">' + o.desc + '</span>' +
        chips +
      '</span>' +
      '<span class="gh-mod__go">' + ghSvg('chevron') + '</span>';

    card.addEventListener('click', function () {
      if (o.view !== self.currentView) {
        self.currentView = o.view;
        self.render();
      }
    });
    return card;
  }

  // 📦811 · Placeholder premium (solo se muestra si llega una vista desconocida)
  _renderPlaceholder(content, viewId) {
    var t = GESTION_HUMANA_TITLES[viewId] || { title: viewId, subtitle: '' };
    var item = GESTION_HUMANA_NAV.find(function (n) { return n.id === viewId; });
    var icon = item ? item.icon : 'grid';
    content.innerHTML =
      '<div class="gh-home-scroll">' +
      '<div class="gh-placeholder">' +
        '<div class="gh-placeholder__icon">' + ghSvg(icon) + '</div>' +
        '<h2>' + t.title + '</h2>' +
        '<p>' + t.subtitle + '</p>' +
        '<p style="margin-top:10px;">Esta vista se implementará en una fase posterior del rediseño de Gestión Humana.</p>' +
      '</div>' +
      '</div>';
  }

  destroy() {
    this._cleanupView();
    if (this._resizeTabsHandler) {
      window.removeEventListener('resize', this._resizeTabsHandler);
      this._resizeTabsHandler = null;
    }
    // 📦719 · Restaurar overflow del body que modificamos en render()
    if (this._prevBodyOverflow !== undefined) {
      document.body.style.overflow = this._prevBodyOverflow;
      this._prevBodyOverflow = undefined;
    }
  }
}

window.GestionHumanaHome = GestionHumanaHome;
