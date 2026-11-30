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
  { id: 'seleccion',     label: 'Selección',        shortLabel: 'Selección',   icon: 'clipboard',  group: 'Gestión' },
  { id: 'contratacion',  label: 'Contratación',     shortLabel: 'Contratación', icon: 'userplus',  group: 'Gestión' },
  { id: 'carpetas',      label: 'Carpetas',         shortLabel: 'Carpetas',     icon: 'folder',    group: 'Documentos' },
  { id: 'firma-electronica', label: 'Firma electrónica', shortLabel: 'Firma electr.', icon: 'filepen', group: 'Documentos' },
  // 📦1042 · Los anexos (Anexo de Encargo y de Nube) NO viven acá: son una
  // gestión de K+AIR (credencial administrativa), no de personal. Se
  // gestionan por empresa desde Configuración → Gestión de Empresas →
  // "Configurar Firma Electrónica", al final del modal.
  { id: 'personal',      label: 'Base de Personal', shortLabel: 'B. Pers.',    icon: 'users',      group: 'Gestión' },
  { id: 'vacaciones',    label: 'Vacaciones',       shortLabel: 'Vacaciones',  icon: 'umbrella',   group: 'Gestión' },
  { id: 'permisos',      label: 'Permisos y Estados', shortLabel: 'P. y Est.', icon: 'filemed',    group: 'Gestión' },
  { id: 'comunicacion',  label: 'Comunicación',     shortLabel: 'Comunicación', icon: 'megaphone', group: 'Colaboración' }
];

// 📦1135 · Los DOS modulos de Gestion Humana (decision del owner del 30-nov).
// El home NO se duplica: cada modulo trae su perfil y de ahi salen su nav y su
// grid de areas. El nombre viejo "Gestion Humana" se conserva como perfil
// COMPLETO, para la migracion de permisos y para las pruebas.
var GH_PERFILES = {
  'Selección y Contratación': {
    vistas: ['dashboard', 'seleccion', 'contratacion', 'firma-electronica'],
    subtitulo: 'Selección y contratación de personal',
    // 📦1139 · De que RESUMEN es este modulo: 'ingreso' (candidatos y
    // procesos) o 'personal' (la vida del trabajador). El nombre viejo
    // ("Gestion Humana") cae en 'personal', como el Dashboard de la 📦1137.
    resumen: 'ingreso'
  },
  'Gestión del Personal': {
    vistas: ['dashboard', 'personal', 'carpetas', 'vacaciones', 'permisos', 'comunicacion'],
    subtitulo: 'Gestión del personal',
    resumen: 'personal'
  }
};

// 📦1138 · Las VISTAS TRANSVERSALES no son pestañas: son la costura
// entre los dos módulos. La ficha del trabajador se abre desde el
// pipeline del módulo 1 (paso 5) y desde el módulo 2.
var GH_VISTAS_TRANSVERSALES = ['trabajador-detalle'];

// El perfil de migracion: todas las vistas (el modulo viejo).
var GH_PERFILOS_TODAS = {
  vistas: ['dashboard', 'contratacion', 'carpetas', 'firma-electronica', 'personal', 'vacaciones', 'permisos', 'comunicacion'],
  subtitulo: 'Sistema de Gestión de Personal',
  // 📦1139 · El nombre viejo es el resumen de PERSONAL (como venia).
  resumen: 'personal'
};

// Diccionario de SVG (24×24, stroke-based)
var GH_SVG = {
  grid:      '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  chart:     '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M7 14l4-4 4 3 5-6"/><circle cx="20" cy="7" r="0.6"/>',
  userplus:  '<circle cx="10" cy="7" r="3.5"/><path d="M3.5 20c0-3.6 2.9-5.5 6.5-5.5s6.5 1.9 6.5 5.5"/><path d="M18.5 8v5M16 10.5h5"/>',
  clipboard: '<path d="M8 4.5H6.5A1.5 1.5 0 0 0 5 6v13.5A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H16"/><rect x="8" y="2.5" width="8" height="4" rx="1.2"/><path d="M9 12.6l2.2 2.2L15.5 10"/>',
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
  seleccion:    { title: 'Selección',        subtitle: 'Candidatos en las etapas 1 a 3 del ingreso' },
  personal:     { title: 'Base de Personal', subtitle: 'Listado y gestión de trabajadores' },
  contratacion: { title: 'Contratación',     subtitle: 'Pipeline de onboarding de 6 pasos' },
  vacaciones:   { title: 'Vacaciones',       subtitle: 'Programación, aprobaciones y notificaciones' },
  permisos:     { title: 'Permisos y Estados', subtitle: 'Incapacidades, maternidad, luto y permisos diversos' },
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
      cancelados: null,
      // 📦1139 · Los KPIs del modulo del Personal (el modulo 2).
      personalLista: null,
      afiliadosCompletos: null,
      expedientesCompletos: null,
      expedientesTotal: null,
      ausenciasLista: null,
      ausenciasTotal: null,
      ausenciasTotalGeneral: null,
      ausenciasEnCurso: null,
      serieAfiliacion: null,
      serieAusencias: null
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

  // 📦1135 · El perfil del modulo: que vistas tiene. Si el modulo no esta en
  // GH_PERFILES (el nombre viejo, o uno nuevo todavia sin perfil), rigen todas.
  _perfil() {
    if (GH_PERFILES[this.moduleName]) return GH_PERFILES[this.moduleName];
    return GH_PERFILOS_TODAS;
  }

  // 📦1135 · El nav del modulo: "Resumen" (el home) mas SUS vistas.
  // 📦1138 · ¿Esta vista se puede abrir desde ESTE módulo?
  _vistaEsDelModulo(id) {
    if (GH_VISTAS_TRANSVERSALES.indexOf(id) >= 0) return true;
    return this._navItems().some(function (i) { return i.id === id; });
  }

  // 📦1138 · ¿De qué módulo es una vista? (para decirle al usuario dónde está)
  _moduloDeVista(id) {
    var nombres = Object.keys(GH_PERFILES);
    for (var i = 0; i < nombres.length; i++) {
      if (GH_PERFILES[nombres[i]].vistas.indexOf(id) >= 0) return nombres[i];
    }
    return null;
  }

  // 📦1138 · El nombre legible de una vista.
  _etiquetaDeVista(id) {
    for (var i = 0; i < GESTION_HUMANA_NAV.length; i++) {
      if (GESTION_HUMANA_NAV[i].id === id) return GESTION_HUMANA_NAV[i].label;
    }
    return id;
  }

  // 📦1138 · Aviso: la vista que pidieron es de otro módulo.
  _avisarVistaAjena(id) {
    var duenio = this._moduloDeVista(id);
    var etiqueta = this._etiquetaDeVista(id);
    var msg = duenio
      ? ('«' + etiqueta + '» está en el módulo «' + duenio + '».')
      : ('«' + etiqueta + '» no está en este módulo.');
    var t = this._toast;
    if (t && t.info) t.info(msg);
    else if (t && t.show) t.show(msg, 'info');
    else console.warn('[GestionHumanaHome]', msg);
  }

  // 📦1138 · Helper de toast (mismo patrón que el resto del módulo).
  get _toast() {
    if (window.parent && window.parent.GestionHumanaToast) return window.parent.GestionHumanaToast;
    if (window.GestionHumanaToast) return window.GestionHumanaToast;
    var k = (window.parent && window.parent.KAIRToast) ? window.parent.KAIRToast : window.KAIRToast;
    if (k) return k;
    return { success: function () {}, error: function () {}, warning: function () {}, info: function () {}, show: function () {} };
  }

  _navItems() {
    var perfil = this._perfil();
    return GESTION_HUMANA_NAV.filter(function (item) {
      return item.id === 'home' || perfil.vistas.indexOf(item.id) >= 0;
    });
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

  // 📦1135 · El titulo del header y del breadcrumb son el NOMBRE del modulo.
  _updateModuleTitle() {
    var nombre = this.moduleName || 'Gestión Humana';
    var t = this.container.querySelector('#gh-module-title');
    if (t) t.textContent = nombre;
    var b = this.container.querySelector('#gh-breadcrumb-current');
    if (b) b.textContent = nombre;
  }

  // 📦811 · Header: subtítulo dinámico con la empresa (antes venía quemado "TEMPOACTIVA EST S.A.S.")
  _updateSubtitle() {
    var el = this.container.querySelector('#gh-subtitle');
    if (!el) return;
    var empresa = this.companyName && this.companyName !== 'default_company' ? this.companyName : null;
    var base = this._perfil().subtitulo || 'Sistema de Gestión de Personal';
    el.textContent = base + (empresa ? ' — ' + empresa : '');
  }

  // 📦817 · Header pill "Empresa activa": nombre dinámico de la empresa
  _updateCompanyPill() {
    var nameEl = this.container.querySelector('#gh-company-name');
    if (!nameEl) return;
    var empresa = this.companyName && this.companyName !== 'default_company' ? this.companyName : null;
    nameEl.textContent = empresa || 'Sin empresa';
    nameEl.title = empresa || 'Sin empresa seleccionada';
  }

  // 📦1139 · Que RESUMEN es este modulo: 'ingreso' o 'personal'. El nombre
  // viejo ("Gestion Humana") cae en 'personal', como el Dashboard de la 📦1137.
  _resumenTipo() {
    var p = this._perfil();
    return p.resumen || 'personal';
  }

  // 📦1139 · Ir a una vista del MODULO. Si la vista es de otro modulo, no
  // navega: avisa donde esta (el mismo camino que el bus de la 📦1138).
  _irAVista(vista) {
    if (!vista) return;
    if (!this._vistaEsDelModulo(vista)) {
      this._avisarVistaAjena(vista);
      return;
    }
    if (this.currentView !== vista) {
      this.currentView = vista;
      this.render();
    }
  }

  // === DATA ===
  // 📦1139 · El RESUMEN (home) se bifurca por MODULO, igual que el
  // Dashboard en la 📦1137. Cada modulo pide SOLO las fuentes que usa:
  //   · 'ingreso'  → modulo "Seleccion y Contratacion": el pipeline.
  //   · 'personal' → modulo "Gestion del Personal": padron, expedientes y ausencias.
  async _loadKpis() {
    if (!window.electronAPI) return;
    var companyName = this.currentCompany;
    if (!companyName || companyName === 'default_company') return;
    var api = window.electronAPI;
    var self = this;
    var pedir = function (fn, extra) {
      if (typeof fn !== 'function') return Promise.resolve({ success: false });
      try {
        var p = { companyName: companyName };
        if (extra) {
          for (var k in extra) {
            if (Object.prototype.hasOwnProperty.call(extra, k)) p[k] = extra[k];
          }
        }
        return Promise.resolve(fn.call(api, p)).catch(function () { return { success: false }; });
      } catch (e) { return Promise.resolve({ success: false }); }
    };
    try {
      if (this._resumenTipo() === 'ingreso') {
        var r2 = await pedir(api.ghListContrataciones);
        if (r2 && r2.success) {
          var cs = r2.data.contrataciones || [];
          this.kpis.contratacionesTotal = r2.data.count;
          this.kpis.contratacionesEnProceso = cs.filter(function (c) { return c.estado === 'en_proceso'; }).length;
          this.kpis.completados = cs.filter(function (c) { return c.estado === 'completado'; }).length;
          this.kpis.cancelados = cs.filter(function (c) { return c.estado === 'cancelado'; }).length;
          // 📦1132 · La lista completa se guarda para armar las curvas de 12 meses
          // (el home ya cargaba TODO el pipeline: no hace falta tocar el backend).
          this.kpis.contratacionesLista = cs;
        }
      } else {
        var res = await Promise.all([
          pedir(api.ghListPersonal),
          // pageSize 1: los KPIs y el total del backend son GLOBALES, asi que
          // no hace falta bajar los 50 expedientes de la primera pagina.
          pedir(api.ghListExpedientes, { pageSize: 1 }),
          pedir(api.ghListVacaciones),
          pedir(api.ghListPermisos)
        ]);
        if (res[0] && res[0].success) {
          var ps = res[0].data.personales || [];
          this.kpis.personalTotal = res[0].data.count;
          this.kpis.personalActivos = ps.filter(function (p) { return p.estado === 'activo'; }).length;
          this.kpis.personalLista = ps;
          this.kpis.afiliadosCompletos = ps.filter(function (p) { return self._tieneAfiliacion(p); }).length;
          this.kpis.serieAfiliacion = this._serie12MesesGhCount(ps, function (p) { return self._fechaAfiliacionCompleta(p); });
        }
        if (res[1] && res[1].success) {
          this.kpis.expedientesTotal = res[1].data.count || 0;
          this.kpis.expedientesCompletos = (res[1].data.kpis && res[1].data.kpis.expedientesCompletos) || 0;
        }
        var aus = [];
        if (res[2] && res[2].success) aus = aus.concat(res[2].data.vacaciones || []);
        if (res[3] && res[3].success) aus = aus.concat(res[3].data.permisos || []);
        this.kpis.ausenciasLista = aus;
        this.kpis.ausenciasTotalGeneral = aus.length;
        this.kpis.serieAusencias = this._serie12MesesGhCount(aus, function (a) { return a.fechaInicio; });
        this.kpis.ausenciasTotal = this.kpis.serieAusencias.reduce(function (s, n) { return s + n; }, 0);
        this.kpis.ausenciasEnCurso = aus.filter(function (a) { return self._ausenciaEnCurso(a); }).length;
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
        if (!e || !e.detail || !e.detail.view) return;
        var destino = e.detail.view;
        if (destino === self.currentView) return;
        // 📦1138 · El bus NO saca al usuario de su módulo: si la vista no
        // es de su perfil, no navega y le dice en qué módulo está. Antes
        // montaba lo que le pidieran (un atajo podía mandar al usuario
        // a un módulo donde no tiene permiso).
        if (!self._vistaEsDelModulo(destino)) {
          self._avisarVistaAjena(destino);
          return;
        }
        // La ficha del trabajador viaja con su id.
        if (e.detail.personalId) self._fichaPersonalId = e.detail.personalId;
        self.currentView = destino;
        self.render();
      };
      window.addEventListener('gh-shell-navigate', this._navHandler);
    }

    // 📦1135 · Titulo del modulo (header + breadcrumb)
    this._updateModuleTitle();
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
      var r = await fetch('modules/gestion-humana/gestion-humana-home.html?v=GH-20261130-resumen');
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
          '<span class="gh-breadcrumb__current" id="gh-breadcrumb-current">Gestión Humana</span>' +
        '</nav>' +
        '<div class="gh-header__row">' +
          '<div class="gh-header__left">' +
            '<div class="gh-header__id">' +
              '<span class="gh-header__badge" aria-hidden="true">' + ghSvg('users') + '</span>' +
              '<div class="gh-header__text">' +
                '<h1 class="gh-header__title" id="gh-module-title">Gestión Humana</h1>' +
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

    this._navItems().forEach(function (item) {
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
    // 📦1139 · BLINDAJE: el home NUNCA monta una vista de otro modulo. Antes,
    // el pie de las metricas saltaba directo (sin pasar por el bus de la 📦1138)
    // y el modulo 2 terminaba dentro de "Contratacion", que es del modulo 1.
    if (this.currentView !== 'home' && !this._vistaEsDelModulo(this.currentView)) {
      var ajena = this.currentView;
      this.currentView = 'home';
      this._avisarVistaAjena(ajena);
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
      case 'seleccion':
        this._mountExistingView(content, 'SeleccionComponent', 'Selección');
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
      // 📦1138 · La ficha del trabajador es una vista TRANSVERSAL: la abre
      // el paso 5 del pipeline (módulo 1) y no es una pestaña.
      case 'trabajador-detalle':
        this._mountExistingView(content, 'TrabajadorDetalleComponent', 'Ficha del trabajador', this._fichaPersonalId);
        break;
      default:
        this._renderPlaceholder(content, this.currentView);
        break;
    }
  }

  // 📦1138 · `extra` es el dato que la vista necesita aparte (el id del
  // trabajador, para la ficha). Los views que no lo necesitan lo
  // reciben como undefined y no lo usan.
  _mountExistingView(content, className, subName, extra) {
    if (typeof window[className] !== 'function') {
      this._renderMissingComponent(content, className);
      return;
    }
    try {
      this.viewInstance = new window[className](
        content,
        this.companyName,
        this.moduleName,
        subName,
        function () { self.currentView = 'home'; self.render(); },
        extra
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
    // 📦1139 · El HERO es del MODULO: el de ingreso habla de procesos y el
    // de personal, de trabajadores. Antes los dos mostraban la misma cifra.
    var esIngreso = this._resumenTipo() === 'ingreso';
    var heroTitulo = esIngreso ? 'El ingreso, bajo control' : 'Talento humano bajo control';
    var heroValor = esIngreso ? this.kpis.contratacionesEnProceso : this.kpis.personalActivos;
    var heroLabel = esIngreso ? 'procesos en curso' : 'trabajadores activos';
    var heroFoot = esIngreso
      ? ('de ' + this._fmt(this.kpis.contratacionesTotal) + ' iniciados')
      : ('de ' + this._fmt(this.kpis.personalTotal) + ' registrados');
    hero.innerHTML =
      '<div class="gh-hero__main">' +
        '<span class="gh-hero__eyebrow">Resumen del módulo</span>' +
        '<h2 class="gh-hero__title">' + heroTitulo + '</h2>' +
      '</div>' +
      '<div class="gh-hero__stat">' +
        '<span class="gh-hero__value">' + this._fmt(heroValor) + '</span>' +
        '<span class="gh-hero__label">' + heroLabel + '</span>' +
        '<span class="gh-hero__foot">' + heroFoot + '</span>' +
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

    // 📦1139 · Las 3 metricas son del MODULO (no del modulo viejo): el modulo 1
    // mide el INGRESO y el modulo 2 la VIDA del trabajador. Cada pie abre una
    // vista DE SU PROPIO modulo.
    var listaMetricas = this._metricasResumen();
    listaMetricas.forEach(function (m) {
      metrics.appendChild(self._renderMetricV2(m));
    });
    scrollWrap.appendChild(metrics);
    heroRow.appendChild(metrics);
    scrollWrap.appendChild(heroRow);
    // ── GRID DE ÁREAS ──
    var head = document.createElement('div');
    head.className = 'gh-modwrap__head';
    head.innerHTML = '<h3>Áreas del módulo</h3><span class="gh-modwrap__count" id="gh-areas-count"></span>';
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
      { view: 'seleccion', icon: 'clipboard', accent: '#0891b2', tint: 'rgba(8,145,178,.12)',
        title: 'Selección', sub: 'Candidatos',
        desc: 'Tablero de los candidatos en selección: memo, contacto y exámenes médicos, con el estado de cada etapa y los datos de cada candidato.' },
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
    // 📦1135 · Cada modulo muestra SOLO sus areas (las del resto viven en el otro).
    var perfil = this._perfil();
    CARDS = CARDS.filter(function (c) { return perfil.vistas.indexOf(c.view) >= 0; });

    // 📦1133 · El conteo sale de las areas reales (no es un texto fijo).
    var countEl = head.querySelector('#gh-areas-count');
    if (countEl) countEl.textContent = CARDS.length + ' vistas';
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
    // 📦1139 · La serie con filtro de estado delega en la serie general:
    // la ventana de 12 meses se calcula UNA sola vez en el codigo.
    return this._serie12MesesGhCount(contrataciones, function (c) {
      if (!c || c.estado !== estado) return null;
      return fechaDe(c);
    });
  }

  // 📦1139 · La curva de una lista SIN filtro de estado (afiliacion,
  // ausencias): cuenta por mes lo que paso en cada mes.
  _serie12MesesGhCount(lista, fechaDe) {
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
    (lista || []).forEach(function (c) {
      if (!c) return;
      var k = self._mesDeGh(fechaDe(c));
      if (k && cuenta.hasOwnProperty(k)) cuenta[k]++;
    });
    return claves.map(function (k) { return cuenta[k]; });
  }

  // 📦1139 · El "hoy" local (YYYY-MM-DD). Se arma con la fecha local, no con
  // toISOString(): UTC puede correr el dia (trampa 268).
  _hoyGh() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }

  // 📦1139 · El trabajador tiene las 4 afiliaciones (EPS, pension, ARL y caja)?
  _tieneAfiliacion(p) {
    if (!p) return false;
    return !!(p.eps && p.pension && p.arl && p.cajaCompensacion);
  }

  // 📦1139 · El mes en que quedo completa la afiliacion: la mas reciente de
  // las 4 fechas. Sin las 4 fechas no se puede datar (no se inventa).
  _fechaAfiliacionCompleta(p) {
    if (!p || !this._tieneAfiliacion(p)) return null;
    var fechas = [p.epsFecha, p.pensionFecha, p.arlFecha, p.cajaFecha];
    var max = null;
    for (var i = 0; i < fechas.length; i++) {
      var f = fechas[i];
      if (!f) continue;
      var s = String(f).slice(0, 10);
      if (!max || s > max) max = s;
    }
    return max;
  }

  // 📦1139 · La ausencia esta en curso hoy (hoy esta entre inicio y fin)?
  _ausenciaEnCurso(a) {
    if (!a) return false;
    var hoy = this._hoyGh();
    var ini = a.fechaInicio ? String(a.fechaInicio).slice(0, 10) : '';
    var fin = a.fechaFin ? String(a.fechaFin).slice(0, 10) : '';
    if (!ini) return false;
    if (fin && hoy > fin) return false;
    return hoy >= ini;
  }

  // 📦1139 · Las 3 metricas del Resumen son del MODULO:
  //   · modulo 1 (ingreso): el pipeline (en proceso / completados / cancelados).
  //   · modulo 2 (personal): padron (afiliacion), expedientes y ausencias.
  _metricasResumen() {
    if (this._resumenTipo() === 'ingreso') return this._metricasIngreso();
    return this._metricasPersonal();
  }

  // 📦1139 · Modulo 1: el frente de entrada. Sus 3 metricas son del pipeline
  // y su pie abre "Contratacion", que es de este modulo.
  _metricasIngreso() {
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

    return [
      {
        clave: 'enproceso',
        label: 'Contrataciones en proceso',
        value: enProceso,
        total: totalCt,
        sub: 'Por mes de inicio',
        chipTone: chipEnProceso[0],
        chipTexto: chipEnProceso[1],
        serie: this._serie12MesesGh(listaCt, 'en_proceso', function (c) { return c.memoFecha || c.createdAt; }),
        pieTexto: 'Ver el pipeline',
        vista: 'contratacion'
      },
      {
        clave: 'completados',
        label: 'Onboarding completados',
        value: completados,
        total: totalCt,
        sub: 'Por mes de finalización',
        chipTone: chipCompletados[0],
        chipTexto: chipCompletados[1],
        serie: this._serie12MesesGh(listaCt, 'completado', function (c) { return c.s400Fecha || c.updatedAt; }),
        pieTexto: 'Ver los completados',
        vista: 'contratacion'
      },
      {
        clave: 'cancelados',
        label: 'Procesos cancelados',
        value: cancelados,
        total: totalCt,
        sub: 'Por mes de descarte',
        chipTone: chipCancelados[0],
        chipTexto: chipCancelados[1],
        serie: this._serie12MesesGh(listaCt, 'cancelado', function (c) { return c.updatedAt; }),
        // La vista de Contratacion NO lista los cancelados: el pie no promete
        // mostrarlos, solo abre la vista del pipeline.
        pieTexto: 'Ver Contratación',
        vista: 'contratacion'
      }
    ];
  }

  // 📦1139 · Modulo 2: la vida del trabajador. Sus 3 metricas son SUyas:
  // afiliacion (Base de Personal), expedientes (Carpetas) y ausencias
  // (Vacaciones). NINGUNA apunta a "Contratacion": esa es del modulo 1.
  _metricasPersonal() {
    var totalAfil = this.kpis.personalTotal || 0;
    var afilCompletos = this.kpis.afiliadosCompletos || 0;
    var sinAfiliar = Math.max(0, totalAfil - afilCompletos);
    var chipAfil = !totalAfil ? ['slate', 'Sin datos']
      : (sinAfiliar > 0 ? ['warn', sinAfiliar + ' sin completar'] : ['ok', 'Todos completos']);

    var totalExp = this.kpis.expedientesTotal || 0;
    var expCompletos = this.kpis.expedientesCompletos || 0;
    var expIncompletos = Math.max(0, totalExp - expCompletos);
    var chipExp = !totalExp ? ['slate', 'Sin datos']
      : (expIncompletos > 0 ? ['warn', expIncompletos + ' por completar'] : ['ok', 'Todos completos']);

    var totalAus = this.kpis.ausenciasTotal || 0;
    var ausEnCurso = this.kpis.ausenciasEnCurso || 0;
    var chipAus = !totalAus ? ['slate', 'Sin datos']
      : (ausEnCurso > 0 ? ['warn', ausEnCurso + ' en curso'] : ['ok', 'Al día']);

    return [
      {
        clave: 'afiliados',
        label: 'Trabajadores afiliados',
        value: afilCompletos,
        total: totalAfil,
        sub: 'Con EPS, pensión, ARL y caja',
        chipTone: chipAfil[0],
        chipTexto: chipAfil[1],
        serie: this.kpis.serieAfiliacion || [],
        pieTexto: 'Ver Base de Personal',
        vista: 'personal'
      },
      {
        clave: 'expedientes',
        label: 'Expedientes completos',
        value: expCompletos,
        total: totalExp,
        sub: 'Con los documentos del expediente',
        chipTone: chipExp[0],
        chipTexto: chipExp[1],
        // La base no guarda el historico de expedientes: la curva NO se inventa.
        serie: [],
        pieTexto: 'Ver Carpetas',
        vista: 'carpetas'
      },
      {
        clave: 'ausencias',
        label: 'Ausencias registradas',
        value: totalAus,
        total: this.kpis.ausenciasTotalGeneral || 0,
        sub: 'Vacaciones y permisos (12 meses)',
        chipTone: chipAus[0],
        chipTexto: chipAus[1],
        serie: this.kpis.serieAusencias || [],
        pieTexto: 'Ver Vacaciones',
        vista: 'vacaciones'
      }
    ];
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
      // 📦1139 · El pie pasa por el MISMO camino validado que el bus: si la
      // vista es de otro modulo, no navega y avisa donde esta.
      pie.addEventListener('click', function () {
        self._irAVista(m.vista);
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
