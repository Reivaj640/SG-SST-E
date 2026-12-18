// modules/gestion-humana/contratacion/index.js
// 📦756 · Contratación — Cards EN PROCESO + COMPLETADOS (vista moderna)
//
// Layout:
//   - 4 KPIs: Total Procesos, En Proceso, Completados, Ingresan Esta Semana
//   - Header de sección + botón "Nueva Contratación"
//   - Grid 2 cols: "EN PROCESO" (cards grandes con pipeline)
//   - Lista: "COMPLETADOS RECIENTEMENTE" (cards simples)
//   - Modal "Nueva Contratación" (9 campos)
//   - Modal "Detalle" (6 pasos verticales expandibles)
//
// Backend: gh:list-contrataciones, gh:list-sedes, gh:create-contratacion,
//          gh:update-contratacion, gh:marcar-paso, gh:delete-contratacion

class ContratacionComponent {
  constructor(container, companyName, moduleName, submoduleName, onBack) {
    this.container = container;
    this.companyName = companyName;
    this.moduleName = moduleName;
    this.submoduleName = submoduleName;
    this.onBack = onBack;
    this.contrataciones = [];
    this.sedes = [];
    this.sedesById = {};
  }

  // ─── Constantes de los 6 pasos del pipeline ───
  static get PASOS() {
    return [
      { num: 1, label: 'Memo / Correo',          desc: 'Recepción del memo con datos del trabajador',  icon: 'fa-envelope' },
      { num: 2, label: 'Contacto Aspirante',     desc: 'Llamar/WhatsApp para citar el día antes del ingreso', icon: 'fa-phone' },
      { num: 3, label: 'Exámenes Médicos',       desc: 'Coordinar con IPS según fecha de ingreso',     icon: 'fa-stethoscope' },
      { num: 4, label: 'Firma de Documentos',    desc: '7 formatos: autorizaciones, datos, contrato, cartas', icon: 'fa-pen' },
      { num: 5, label: 'Afiliaciones',           desc: 'EPS, Pensión, ARL, Caja de Compensación',     icon: 'fa-shield-halved' },
      { num: 6, label: 'Activación S400',        desc: 'Activación en sistema interno tras autorización', icon: 'fa-microchip' }
    ];
  }

  // ─── Helpers ───
  // Getter (NO método): todo el módulo lo usa como propiedad
  // (this._toast.success(...)). Si fuera método, cada acceso lanzaría
  // TypeError y abortaría los refrescos que vienen después del aviso.
  get _toast() {
    // 📦GESTION-HUMANA-TOAST — Helper estandarizado con title+subtitle+type.
    if (window.parent && window.parent.GestionHumanaToast) return window.parent.GestionHumanaToast;
    if (window.GestionHumanaToast) return window.GestionHumanaToast;
    // Fallback: KAIRToast directo (compatibilidad si el helper no cargó).
    var k = (window.parent && window.parent.KAIRToast) ? window.parent.KAIRToast : window.KAIRToast;
    if (k) return k;
    // Última red: objeto nulo para que un helper ausente nunca bloquee
    // las recargas de la lista ni los refrescos del modal.
    return { success: function () {}, error: function () {}, warning: function () {}, info: function () {}, show: function () {} };
  }
  _showToast(msg, type) {
    var t = this._toast;
    if (!t) return;
    // Si el helper está disponible, partir "X: Y" en title/subtitle para mejor legibilidad.
    if (t.success && msg.indexOf(':') > 0 && msg.indexOf(':') < 60) {
      var idx = msg.indexOf(':');
      var title = msg.substring(0, idx).trim();
      var subtitle = msg.substring(idx + 1).trim();
      if (typeof t[type] === 'function') { t[type](title, subtitle); return; }
    }
    if (typeof t.show === 'function') t.show(msg, type || 'info');
  }
  _confirmDialog() { return (window.parent && window.parent.KairConfirm) ? window.parent.KairConfirm : window.KairConfirm; }
  _escHtml(s) { if (s == null) return ''; return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  _initials(nombres, apellidos) {
    var n = (nombres || '').trim();
    var a = (apellidos || '').trim();
    var i1 = n ? n.charAt(0) : '';
    var i2 = a ? a.charAt(0) : '';
    return (i1 + i2).toUpperCase() || '?';
  }
  _fmtCurrency(v) {
    if (v == null || v === '') return '—';
    var n = Number(v);
    if (isNaN(n)) return '—';
    return '$' + n.toLocaleString('es-CO');
  }
  _fmtDate(iso) {
    if (!iso) return '—';
    try {
      var d = new Date(iso);
      if (isNaN(d.getTime())) return '—';
      return d.toLocaleDateString('es-CO', { year: 'numeric', month: '2-digit', day: '2-digit' });
    } catch (e) { return iso; }
  }
  _isoToInputDate(iso) {
    if (!iso) return '';
    try { return new Date(iso).toISOString().slice(0, 10); } catch (e) { return ''; }
  }
  _inputDateToIso(s) {
    if (!s) return '';
    try { return new Date(s + 'T12:00:00').toISOString(); } catch (e) { return ''; }
  }
  _todayIso() { return new Date().toISOString().slice(0, 10); }
  _isSameWeek(iso) {
    if (!iso) return false;
    var d = new Date(iso);
    if (isNaN(d.getTime())) return false;
    var now = new Date();
    var start = new Date(now);
    start.setHours(0, 0, 0, 0);
    start.setDate(now.getDate() - now.getDay()); // domingo
    var end = new Date(start);
    end.setDate(start.getDate() + 7);
    return d >= start && d < end;
  }

  // ─── Ámbito de la vista ───
  // 📦1226 · La pantalla muestra TODO el pipeline de contratación (las 6
  // etapas) y los completados.
  //
  // Antes (📦1136) esta pantalla se quedaba con las etapas 4 a 6 y las
  // etapas 1 a 3 (memo, contacto, exámenes) las mostraba la vista
  // "Selección", que era una SUBCLASE de esta. Desde el 📦1152 (ST-09) la
  // vista "Selección" es otra cosa: el TABLERO de candidatos. El proceso
  // de contratación que nace ahí (cuando el candidato queda CONTRATADO)
  // arranca en el PASO 1, y con el filtro viejo quedaba INVISIBLE en las
  // DOS pantallas: nadie lo veía y el proceso se perdía. Ahora la pantalla
  // muestra el pipeline entero: lo que nace en Selección se ve acá y se
  // trabaja acá.
  _scopeFilter(c) {
    if (!c) return false;
    return c.estado === 'en_proceso' || c.estado === 'completado';
  }

  // ─── Cálculos KPI ───
  _kpis() {
    var self = this;
    var enProceso   = this.contrataciones.filter(function (c) { return c.estado === 'en_proceso'; });
    var completados = this.contrataciones.filter(function (c) { return c.estado === 'completado'; });
    var total       = this.contrataciones.filter(function (c) { return c.estado !== 'cancelado'; }).length;
    var estaSemana  = this.contrataciones.filter(function (c) { return self._isSameWeek(c.fechaIngreso); }).length;
    return {
      total:        total,
      enProceso:    enProceso.length,
      completados:  completados.length,
      estaSemana:   estaSemana,
      enProcesoList: enProceso,
      completadosList: completados
    };
  }

  // ─── Carga de datos ───
  async _loadSedes() {
    if (!window.electronAPI || !this.companyName) return;
    var self = this;
    try {
      var r = await window.electronAPI.ghListSedes({ companyName: this.companyName });
      if (r && r.success && r.data && r.data.sedes) {
        this.sedes = r.data.sedes;
        this.sedesById = {};
        this.sedes.forEach(function (s) { self.sedesById[s.id] = s; });
      }
    } catch (e) { /* noop */ }
  }

  async _loadContrataciones() {
    if (!window.electronAPI || !this.companyName) return;
    var self = this;
    try {
      var r = await window.electronAPI.ghListContrataciones({ companyName: this.companyName });
      if (r && r.success && r.data && r.data.contrataciones) {
        var self = this;
        this.contrataciones = (r.data.contrataciones || []).filter(function (c) { return self._scopeFilter(c); });
        this._renderAll();
      } else {
        this._toast.error('Error', ((r && r.error && r.error.message) || 'desconocido'));
      }
    } catch (e) {
      this._toast.error('Error', e.message);
    }
  }

  // ─── Fetch + fallback HTML ───
  async _fetchHtml() {
    try {
      var r = await fetch('modules/gestion-humana/contratacion/index.html?v=GH-20261218-ct1228');
      if (r.ok) return await r.text();
    } catch (e) { console.warn('[Contratacion] fetch HTML falló, usando fallback inline:', e.message); }
    return '<div class="ct-wrapper" id="ct-wrapper">' +
      '<div class="ct-kpi-section"><div id="ct-kpi-bar" class="ct-kpi-bar gh-cards"></div></div>' +
      '<div class="ct-section-head">' +
        '<div class="ct-section-head__text"><h2 class="ct-section-head__title">Procesos de Contratación</h2>' +
        '<p class="ct-section-head__sub">Workflow paso a paso desde recepción del memo hasta activación en S400</p></div>' +
        '<button id="ct-new-btn" class="ct-btn ct-btn--primary" type="button"><i class="fas fa-plus"></i> Nueva Contratación</button>' +
      '</div>' +
      '<div class="ct-block"><h3 class="ct-block__title">EN PROCESO</h3><div id="ct-en-proceso" class="ct-cards-grid"></div></div>' +
      '<div class="ct-block"><h3 class="ct-block__title">COMPLETADOS RECIENTEMENTE</h3><div id="ct-completados" class="ct-cards-list"></div></div>' +
    '</div>';
  }

  // ─── Render principal ───
  async render() {
    var self = this;
    if (!this._html) this._html = await this._fetchHtml();
    this.container.innerHTML = this._html;

    var newBtn = this.container.querySelector('#ct-new-btn');
    if (newBtn) newBtn.onclick = function () { self._openCreateModal(); };

    this._renderCards();
    this._renderEnProceso();
    this._renderCompletados();

    this._loadSedes();
    this._loadContrataciones();
  }

  _renderAll() {
    this._renderCards();
    this._renderEnProceso();
    this._renderCompletados();
  }

  // 📦1144 · Las CARDS v2 de la vista (el mismo lenguaje del Dashboard).
  // 📦1226 · El filtro vive en `_scopeFilter` y se aplica al cargar: la
  // pantalla muestra el pipeline ENTERO (las 6 etapas) y los completados,
  // asi que sus numeros cuentan ESO, no todo el módulo.
  _renderCards() {
    var bar = this.container.querySelector('#ct-kpi-bar');
    if (!bar || !window.GHKpiCards) return;
    var self = this;
    window.GHKpiCards.render(bar, this._cardsContratacion(), function (vista, item) {
      self._irA(item.ancla);
    });
  }

  // 📦1144 · Las 4 cards de la contratación.
  _cardsContratacion() {
    var cs = this.contrataciones || [];
    var k = this._kpis();
    var f = window.GHKpiCards.fmt;
    var ultimoMes = function (serie) { return (serie && serie.length) ? (serie[11] || 0) : 0; };
    // Las series: los que entraron, los que se cerraron y los ingresos
    // programados, todo por mes.
    var iniciados = window.GHKpiCards.serie12Meses(cs, function (c) { return c.createdAt || c.fechaIngreso; });
    var cerrados = window.GHKpiCards.serie12Meses(cs.filter(function (c) { return c.estado === 'completado'; }), function (c) { return c.s400Fecha || c.updatedAt; });
    var ingresos = window.GHKpiCards.serie12Meses(cs, function (c) { return c.fechaIngreso; });
    // 📦1226 · El desglose por etapa: las 6 del pipeline (la pantalla las
    // muestra todas). La etapa que no tiene NINGUNO se omite del chip: el
    // chip dice donde ESTAN los procesos, no donde no hay ninguno.
    var porPaso = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
    (k.enProcesoList || []).forEach(function (c) {
      var p = c.pasoActual || 1;
      if (porPaso[p] !== undefined) porPaso[p]++;
    });
    var NOMBRE_PASO = { 1: 'memo', 2: 'contacto', 3: 'exámenes', 4: 'firma', 5: 'afiliación', 6: 'activación' };
    var desglose = [];
    for (var pp = 1; pp <= 6; pp++) {
      if (porPaso[pp] > 0) desglose.push(f(porPaso[pp]) + ' ' + NOMBRE_PASO[pp]);
    }
    var pctCierre = k.total > 0 ? Math.round((k.completados / k.total) * 100) : 0;
    return [
      {
        clave: 'ct-total',
        sparkH: 12,
        label: 'Total procesos',
        value: k.total,
        chipTone: k.total > 0 ? 'ok' : 'slate',
        chipTexto: k.total > 0 ? f(ultimoMes(iniciados)) + ' este mes' : 'Sin procesos',
        sub: 'procesos iniciados · últimos 12 meses',
        serie: iniciados,
        pieTexto: 'Ver procesos',
        ancla: '#ct-en-proceso'
      },
      {
        clave: 'ct-proceso',
        sparkH: 12,
        label: 'En proceso',
        value: k.enProceso,
        chipTone: k.enProceso > 0 ? 'warn' : 'ok',
        chipTexto: k.enProceso > 0
          ? desglose.join(' - ')
          : 'Al dia',
        sub: 'las 6 etapas · estado de hoy',
        // Sin serie: el estado de hoy no tiene historial guardado.
        serie: [],
        pieTexto: 'Ver en proceso',
        ancla: '#ct-en-proceso'
      },
      {
        clave: 'ct-completados',
        sparkH: 12,
        label: 'Completados',
        value: k.completados,
        chipTone: pctCierre >= 50 ? 'ok' : (pctCierre > 0 ? 'warn' : 'slate'),
        chipTexto: f(pctCierre) + '% de cierre',
        sub: 'cerrados · últimos 12 meses',
        serie: cerrados,
        pieTexto: 'Ver completados',
        ancla: '#ct-completados-semana'
      },
      {
        clave: 'ct-ingresan',
        sparkH: 12,
        label: 'Ingresan esta semana',
        value: k.estaSemana,
        chipTone: k.estaSemana > 0 ? 'ok' : 'slate',
        chipTexto: f(ultimoMes(ingresos)) + ' este mes',
        sub: 'ingresos programados · últimos 12 meses',
        serie: ingresos,
        pieTexto: 'Ver el resumen',
        ancla: '#ct-completados-stats'
      }
    ];
  }

  // 📦1144 · El pie de la card lleva a la sección de la MISMA pantalla que
  // explica ese número (y la marca un instante).
  _irA(sel) {
    if (!sel) return;
    var el = this.container.querySelector(sel);
    if (!el) return;
    if (typeof el.scrollIntoView === 'function') {
      try { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
      catch (e) { el.scrollIntoView(); }
    }
    if (!el.classList || !el.classList.add) return;
    var self = this;
    el.classList.add('gh-destacado');
    setTimeout(function () {
      if (el.classList && el.classList.remove) el.classList.remove('gh-destacado');
    }, 1400);
  }

  // ─── Render: EN PROCESO (grid de cards) ───
  _renderEnProceso() {
    var cont = this.container.querySelector('#ct-en-proceso');
    if (!cont) return;
    var self = this;
    var list = this.contrataciones.filter(function (c) { return c.estado === 'en_proceso'; });

    if (list.length === 0) {
      // 📦1228 · Un estado vacio que dice que hacer: de donde sale
      // el proceso y como se inicia uno a mano.
      cont.innerHTML = '<div class="ct-vacio">' +
        '<span class="ct-vacio__i">' + this._icoBandeja() + '</span>' +
        '<b class="ct-vacio__t">Todavía no hay procesos en contratación</b>' +
        '<p class="ct-vacio__p">Cuando alguien quede contratado en la pestana Selección, su proceso nace aquí y avanza por los 6 pasos. También podés iniciarlo a mano.</p>' +
        '<div class="ct-vacio__cta"><button type="button" class="selg-btn selg-btn--primary" data-ct-accion="nueva">' +
          this._icoMas() + 'Nueva Contratación</button></div>' +
      '</div>';
      var nueva = cont.querySelector('[data-ct-accion="nueva"]');
      if (nueva) nueva.onclick = function () { self._openCreateModal(); };
      return;
    }

    var html = list.map(function (c) { return self._renderEnProcesoCard(c); }).join('');
    cont.innerHTML = html;

    cont.querySelectorAll('.ct-card').forEach(function (card) {
      var abrir = function () { self._openDetailModal(card.getAttribute('data-id')); };
      card.onclick = abrir;
      // 📦1228 · La tarjeta se abre con el teclado tambien (es un
      // boton para quien no usa el raton).
      card.onkeydown = function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ' || ev.key === 'Spacebar') {
          ev.preventDefault();
          abrir();
        }
      };
    });
  }

  _renderEnProcesoCard(c) {
    var self = this;
    var paso = c.pasoActual || 1;
    var pasoLabel = this._pasoLabel(paso);
    var sedeNombre = c.sedeId && this.sedesById[c.sedeId] ? this.sedesById[c.sedeId].nombre : (c.sedeId || '');
    var initials = this._initials(c.nombres, c.apellidos);

    // 📦1228 · La tarjeta es la de Seleccion: avatar con iniciales
    // (sin el color aleatorio), nombre, cargo, los puntos del avance y los
    // datos en chips. La barra de progreso con el porcentaje se fue: los
    // puntos ya dicen en que paso va el proceso.
    return '<div class="ct-card ct-card--en_proceso selg-tarjeta" role="button" tabindex="0" data-id="' + this._escHtml(c.id) + '">' +
      '<span class="ct-card__head selg-tarjeta__top">' +
        '<span class="selg-av selg-av--sm">' + this._escHtml(initials) + '</span>' +
        '<span>' +
          '<span class="selg-tarjeta__n">' + this._escHtml((c.nombres || '') + ' ' + (c.apellidos || '')) + '</span>' +
          '<span class="selg-tarjeta__c">' + this._escHtml((c.cargo || '—') + ' · ' + (sedeNombre || 'Sin sede')) + '</span>' +
        '</span>' +
      '</span>' +
      '<span class="ct-card__chips">' +
        '<span class="selg-chip selg-chip--cargo">' + this._escHtml(c.cargo || '—') + '</span>' +
        '<span class="selg-badge selg-badge--blue">Paso ' + paso + '/6</span>' +
      '</span>' +
      '<span class="ct-card__avance">' + this._puntosContratacion(c) + '</span>' +
      '<span class="ct-card__contacto">' + this._contactoChips(c) + '</span>' +
      '<span class="ct-card__paso-actual">' + this._icoFlecha() + 'Paso actual: ' + this._escHtml(pasoLabel) + '</span>' +
    '</div>';
  }

  _pasoLabel(n) { return (ContratacionComponent.PASOS[n - 1] || {}).label || '—'; }
  _pasoIcon(n)  { return (ContratacionComponent.PASOS[n - 1] || {}).icon  || 'fa-circle'; }

  // 📦1228 · La fecha corta de la linea de tiempo ("21-12"): el
  // proceso se lee por dia y mes, como en el expediente de Seleccion.
  _fechaCorta(iso) {
    if (!iso) return '';
    var p = String(iso).split('T')[0].split('-');
    if (p.length !== 3) return '';
    return p[2] + '-' + p[1];
  }

  // 📦1228 · Iconos SVG inline: los MISMOS de la vista de Seleccion.
  // Las dos pestanas ("Seleccion" y "Contratacion") viven en la misma pantalla
  // y un icono de otra familia (FontAwesome) se nota al pasar de una a otra.
  _icoCheck() {
    return '<svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
  }
  _icoCheckGrande() {
    return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 11 3 3 8-8"/><path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/></svg>';
  }
  _icoReloj() {
    return '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 7v5l3 2"/></svg>';
  }
  _icoCalendario() {
    return '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="3"/><path d="M8 3v4"/><path d="M16 3v4"/><path d="M4 10h16"/></svg>';
  }
  _icoTelefono() {
    return '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 3h3l1.5 4-2 1.5a12 12 0 0 0 6.5 6.5l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.5 5.2 2 2 0 0 1 6.5 3Z"/></svg>';
  }
  _icoSobre() {
    return '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m3 7 9 6 9-6"/></svg>';
  }
  _icoId() {
    return '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="3"/><path d="M9 8h6"/><path d="M9 12h6"/><path d="M9 16h3"/></svg>';
  }
  _icoEdificio() {
    return '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20V6.5L12 3l8 3.5V20"/><path d="M9 20v-4h6v4"/><path d="M8.5 9h.01"/><path d="M12 9h.01"/><path d="M15.5 9h.01"/></svg>';
  }
  _icoDinero() {
    return '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="2.5"/><path d="M7 10v4"/><path d="M17 10v4"/><path d="M9.5 12h5"/></svg>';
  }
  _icoMas() {
    return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg>';
  }
  _icoBandeja() {
    return '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 13h5l1.5 3h5L16 13h5"/><path d="M5.5 5h13l2.5 8v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5Z"/></svg>';
  }
  _icoFlecha() {
    return '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h13"/><path d="m13 6 6 6-6 6"/></svg>';
  }
  _icoBan() {
    return '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="m6 6 12 12"/></svg>';
  }
  _icoClip() {
    return '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11.5 12 19.5a4.5 4.5 0 0 1-6.5-6L14 5a3 3 0 0 1 4.5 4L11 16.5a1.5 1.5 0 0 1-2-2l6-6"/></svg>';
  }
  _icoNota() {
    return '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4.5h14v15H5z"/><path d="M8.5 9h7"/><path d="M8.5 13h7"/><path d="M8.5 17h4"/></svg>';
  }
  _icoExamen() {
    return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.5 4.5h9a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2Z"/><path d="M10 3v3h4V3"/><path d="M9.5 11h5"/><path d="M9.5 14.5h5"/></svg>';
  }
  _icoDocumento() {
    return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6.5C4 5 5 4 6.5 4h11C19 4 20 5 20 6.5v11c0 1.5-1 2.5-2.5 2.5h-11C5 20 4 19 4 17.5Z"/><path d="M8.5 10.5h7"/><path d="M8.5 14h4.5"/></svg>';
  }
  _icoEscudo() {
    return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5 5 6v6c0 4.2 2.9 7.6 7 8.5 4.1-.9 7-4.3 7-8.5V6Z"/><path d="m9 12 2 2 4-4"/></svg>';
  }
  _icoChip() {
    return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2"/><path d="M10 3v4"/><path d="M14 3v4"/><path d="M10 17v4"/><path d="M14 17v4"/><path d="M3 10h4"/><path d="M3 14h4"/><path d="M17 10h4"/><path d="M17 14h4"/></svg>';
  }
  // El icono de cada paso del pipeline.
  _icoPaso(n) {
    if (n === 1) return this._icoSobre();
    if (n === 2) return this._icoTelefono();
    if (n === 3) return this._icoExamen();
    if (n === 4) return this._icoDocumento();
    if (n === 5) return this._icoEscudo();
    if (n === 6) return this._icoChip();
    return this._icoDocumento();
  }

  // 📦1228 · El avance del proceso con los MISMOS puntos de la tabla
  // de seleccion: verde = hecho, azul = el paso actual, gris = pendiente.
  _puntosContratacion(c) {
    var self = this;
    var total = ContratacionComponent.PASOS.length;
    var puntos = ContratacionComponent.PASOS.map(function (p) {
      var isDone = c[self._pasoBoolKey(p.num)] === 1;
      var isCurrent = c.pasoActual === p.num && !isDone;
      var clase, marca, estado;
      if (isDone) { clase = 'done'; marca = self._icoCheck(); estado = 'hecho'; }
      else if (isCurrent) { clase = 'cur'; marca = String(p.num); estado = 'paso actual'; }
      else { clase = 'todo'; marca = String(p.num); estado = 'pendiente'; }
      return '<span class="selg-dot selg-dot--' + clase + '" title="Paso ' + p.num + ' de ' + total +
        ' · ' + self._escHtml(p.label) + ' · ' + estado + '" aria-hidden="true">' + marca + '</span>';
    });
    var actual = c.pasoActual || 1;
    var texto = 'Paso ' + actual + ' de ' + total + ' · ' + this._pasoLabel(actual);
    return '<span class="selg-dots">' + puntos.join('') +
      '<span class="selg-dots__l">' + this._escHtml(texto) + '</span></span>';
  }

  // 📦1228 · Los datos de contacto en los mismos chips del
  // expediente de seleccion (telefono, correo, C.C., ingreso, empresa y
  // salario): se leen de un vistazo y el telefono y el correo se pueden usar.
  _contactoChips(c) {
    var tel = c.telefono
      ? '<a href="tel:' + this._escHtml(c.telefono) + '">' + this._escHtml(c.telefono) + '</a>'
      : '—';
    var mail = c.correo
      ? '<a href="mailto:' + this._escHtml(c.correo) + '">' + this._escHtml(c.correo) + '</a>'
      : '—';
    return '<span class="selg-mchip">' + this._icoTelefono() + tel + '</span>' +
      '<span class="selg-mchip">' + this._icoSobre() + mail + '</span>' +
      '<span class="selg-mchip">' + this._icoId() + 'C.C. ' + this._escHtml(c.cedula || '—') + '</span>' +
      '<span class="selg-mchip">' + this._icoCalendario() + 'Ingreso ' + this._escHtml(this._fmtDate(c.fechaIngreso)) + '</span>' +
      '<span class="selg-mchip">' + this._icoEdificio() + 'Empresa ' + this._escHtml(c.empresaUsuaria || '—') + '</span>' +
      '<span class="selg-mchip">' + this._icoDinero() + 'Salario ' + this._escHtml(this._fmtCurrency(c.salario)) + '</span>';
  }

  // ─── Render: COMPLETADOS (agrupados por tiempo + stats) ───
  _renderCompletados() {
    var self = this;
    var completados = this.contrataciones.filter(function (c) { return c.estado === 'completado'; });

    // Definir períodos (basados en fecha_ingreso)
    var periodos = {
      semana:    { label: 'Última semana',   days: 7,   items: [] },
      mes:       { label: 'Último mes',      days: 30,  items: [] },
      '3meses':  { label: 'Últimos 3 meses', days: 90,  items: [] },
      semestre:  { label: 'Último semestre', days: 180, items: [] }
    };

    // Agrupar contrataciones por tiempo desde fecha_ingreso
    var now = new Date();
    completados.forEach(function (c) {
      if (!c.fechaIngreso) return;
      var fecha = new Date(c.fechaIngreso);
      if (isNaN(fecha.getTime())) return;
      var diffDays = (now - fecha) / (1000 * 60 * 60 * 24);
      if (diffDays <= 7)        periodos.semana.items.push(c);
      else if (diffDays <= 30)  periodos.mes.items.push(c);
      else if (diffDays <= 90)  periodos['3meses'].items.push(c);
      else if (diffDays <= 180) periodos.semestre.items.push(c);
    });

    // Renderizar cada período en su contenedor
    Object.keys(periodos).forEach(function (key) {
      var p = periodos[key];
      var cont = self.container.querySelector('#ct-completados-' + key);
      var countEl = self.container.querySelector('#ct-completados-' + key + '-count');
      if (countEl) countEl.textContent = '(' + p.items.length + ')';
      if (!cont) return;
      if (p.items.length === 0) {
        // 📦1228 · Sin cajas punteadas vacias: una linea que lo dice.
        cont.innerHTML = '<p class="ct-periodo-vacio">Sin contrataciones completadas en este período.</p>';
        return;
      }
      cont.innerHTML = p.items.map(function (c) { return self._renderCompletadoRow(c); }).join('');
    });

    // Bind clicks en todas las listas
    Object.keys(periodos).forEach(function (key) {
      var cont = self.container.querySelector('#ct-completados-' + key);
      if (!cont) return;
      cont.querySelectorAll('.ct-card-row').forEach(function (row) {
        var abrir = function () { self._openDetailModal(row.getAttribute('data-id')); };
        row.onclick = abrir;
        row.onkeydown = function (ev) {
          if (ev.key === 'Enter' || ev.key === ' ' || ev.key === 'Spacebar') {
            ev.preventDefault();
            abrir();
          }
        };
      });
    });

    // Renderizar stats (mitad derecha)
    this._renderCompletadosStats(completados, periodos);
  }

  // Render de un row de completado (reutilizable)
  _renderCompletadoRow(c) {
    var initials = this._initials(c.nombres, c.apellidos);
    var cargo = c.cargo || '—';
    return '<div class="ct-card-row" role="button" tabindex="0" data-id="' + this._escHtml(c.id) + '">' +
      '<span class="selg-av selg-av--sm">' + this._escHtml(initials) + '</span>' +
      '<span class="ct-card-row__text">' +
        '<span class="ct-card-row__name">' + this._escHtml((c.nombres || '') + ' ' + (c.apellidos || '')) + '</span>' +
        '<span class="ct-card-row__meta">' + this._escHtml(cargo) + ' · Ingresó ' + this._fmtDate(c.fechaIngreso) + '</span>' +
      '</span>' +
      '<span class="selg-badge selg-badge--green">Completado</span>' +
    '</div>';
  }

  // Render de stats (mitad derecha): total + semana + mes + promedio + top cargos
  _renderCompletadosStats(completados, periodos) {
    var self = this;
    var stats = this.container.querySelector('#ct-completados-stats');
    if (!stats) return;

    if (completados.length === 0) {
      // Dejar la columna derecha vacía cuando no hay datos — el empty box grande
      // se ve desalineado vs las 4 sub-secciones de la izquierda. Mejor ausencia.
      stats.innerHTML = '';
      return;
    }

    // Métricas
    var total = completados.length;
    var thisWeek = periodos.semana.items.length;
    var thisMonth = periodos.mes.items.length;

    // Promedio de días entre memo (createdAt) e ingreso (fecha_ingreso)
    var tiempos = [];
    completados.forEach(function (c) {
      if (c.createdAt && c.fechaIngreso) {
        var d1 = new Date(c.createdAt);
        var d2 = new Date(c.fechaIngreso);
        if (!isNaN(d1.getTime()) && !isNaN(d2.getTime())) {
          var diff = (d2 - d1) / (1000 * 60 * 60 * 24);
          if (diff >= 0) tiempos.push(diff);
        }
      }
    });
    var promedio = tiempos.length > 0
      ? Math.round(tiempos.reduce(function (a, b) { return a + b; }, 0) / tiempos.length)
      : null;

    // Top 5 cargos
    var cargoCount = {};
    completados.forEach(function (c) {
      if (c.cargo) cargoCount[c.cargo] = (cargoCount[c.cargo] || 0) + 1;
    });
    var topCargos = Object.keys(cargoCount)
      .map(function (k) { return { nombre: k, count: cargoCount[k] }; })
      .sort(function (a, b) { return b.count - a.count; })
      .slice(0, 5);

    var html = '' +
      '<div class="ct-completados-stat">' +
        '<div class="ct-completados-stat__icon ct-completados-stat__icon--blue"><i class="fas fa-check-double"></i></div>' +
        '<div class="ct-completados-stat__text">' +
          '<div class="ct-completados-stat__value">' + total + '</div>' +
          '<div class="ct-completados-stat__label">Total completados</div>' +
        '</div>' +
      '</div>' +
      '<div class="ct-completados-stat">' +
        '<div class="ct-completados-stat__icon ct-completados-stat__icon--green"><i class="fas fa-calendar-week"></i></div>' +
        '<div class="ct-completados-stat__text">' +
          '<div class="ct-completados-stat__value">' + thisWeek + '</div>' +
          '<div class="ct-completados-stat__label">Esta semana</div>' +
        '</div>' +
      '</div>' +
      '<div class="ct-completados-stat">' +
        '<div class="ct-completados-stat__icon ct-completados-stat__icon--orange"><i class="fas fa-calendar-alt"></i></div>' +
        '<div class="ct-completados-stat__text">' +
          '<div class="ct-completados-stat__value">' + thisMonth + '</div>' +
          '<div class="ct-completados-stat__label">Este mes</div>' +
        '</div>' +
      '</div>' +
      (promedio !== null ?
      '<div class="ct-completados-stat">' +
        '<div class="ct-completados-stat__icon ct-completados-stat__icon--purple"><i class="fas fa-hourglass-half"></i></div>' +
        '<div class="ct-completados-stat__text">' +
          '<div class="ct-completados-stat__value">' + promedio + ' días</div>' +
          '<div class="ct-completados-stat__label">Promedio memo → ingreso</div>' +
        '</div>' +
      '</div>' : '') +
      (topCargos.length > 0 ?
      '<div class="ct-completados-topcargos">' +
        '<div class="ct-completados-topcargos__title">Top cargos completados</div>' +
        topCargos.map(function (c) {
          return '<div class="ct-completados-topcargos__row">' +
            '<span>' + self._escHtml(c.nombre) + '</span>' +
            '<span class="ct-completados-topcargos__count">' + c.count + '</span>' +
          '</div>';
        }).join('') +
      '</div>' : '');

    stats.innerHTML = html;
  }

  // ─── Modal: Nueva Contratación (9 campos) ───
  _openCreateModal() {
    var self = this;
    var sedeOptions = this.sedes.map(function (s) {
      return '<option value="' + self._escHtml(s.id) + '">' + self._escHtml(s.nombre) + '</option>';
    }).join('');

    var html =
      '<div class="ct-modal-backdrop" id="ct-create-backdrop">' +
        '<div class="ct-modal" role="dialog" aria-modal="true">' +
          '<div class="ct-modal__head">' +
            '<div>' +
              '<h2 class="ct-modal__title">Nueva Contratación</h2>' +
              '<p class="ct-modal__sub">Datos del memo/correo inicial</p>' +
            '</div>' +
            '<button class="ct-modal__close" type="button" aria-label="Cerrar">×</button>' +
          '</div>' +
          '<div class="ct-modal__body">' +
            '<form id="ct-create-form" class="ct-form-grid">' +
              '<div class="ct-field"><label>Nombres <span class="req">*</span></label><input type="text" name="nombres" required /></div>' +
              '<div class="ct-field"><label>Apellidos <span class="req">*</span></label><input type="text" name="apellidos" required /></div>' +
              '<div class="ct-field" id="ct-cedula-field">' +
                '<label>Cédula</label>' +
                '<input type="text" name="cedula" id="ct-cedula-input" inputmode="numeric" autocomplete="off" />' +
                '<div class="ct-cedula-warning" id="ct-cedula-warning" hidden>' +
                  '<i class="fas fa-exclamation-triangle"></i>' +
                  '<span id="ct-cedula-warning-msg"></span>' +
                '</div>' +
              '</div>' +
              '<div class="ct-field"><label>Teléfono</label><input type="text" name="telefono" inputmode="numeric" /></div>' +
              '<div class="ct-field"><label>Cargo <span class="req">*</span></label><input type="text" name="cargo" placeholder="Ej: Salvavidas, Recepcionista" required /></div>' +
              '<div class="ct-field"><label>Salario (COP)</label><input type="number" name="salario" placeholder="1300000" /></div>' +
              '<div class="ct-field"><label>Fecha Ingreso <span class="req">*</span></label><input type="date" name="fechaIngreso" required /></div>' +
              '<div class="ct-field"><label>Sede</label><select name="sedeId"><option value="">— sin asignar —</option>' + sedeOptions + '</select></div>' +
              '<div class="ct-field ct-field--full"><label>Empresa Usuaria (Cliente)</label><input type="text" name="empresaUsuaria" placeholder="Ej: COMFAMILIAR ATLANTICO" /></div>' +
            '</form>' +
          '</div>' +
          '<div class="ct-modal__foot">' +
            '<button class="ct-btn ct-btn--ghost" type="button" data-action="cancel">Cancelar</button>' +
            '<button class="ct-btn ct-btn--primary" type="button" data-action="submit"><i class="fas fa-play"></i> Iniciar Proceso</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    var wrap = document.createElement('div');
    wrap.innerHTML = html;
    var backdrop = wrap.firstChild;
    document.body.appendChild(backdrop);

    var close = function () { if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop); };
    backdrop.querySelector('.ct-modal__close').onclick = close;
    backdrop.querySelector('[data-action="cancel"]').onclick = close;
    backdrop.onclick = function (e) { if (e.target === backdrop) close(); };

    // 📦767 · Validación de cédula duplicada (primera barrera UI)
    // Mientras el user tipea: debounce 400ms → consulta exacta.
    // Al hacer submit: validación final sincrónica (carrera-safe).
    var cedulaInput = backdrop.querySelector('#ct-cedula-input');
    var cedulaField = backdrop.querySelector('#ct-cedula-field');
    var cedulaWarning = backdrop.querySelector('#ct-cedula-warning');
    var cedulaWarningMsg = backdrop.querySelector('#ct-cedula-warning-msg');
    var warningActive = false;     // true cuando hay coincidencia
    var lastCheckedCedula = '';    // para no re-consultar el mismo valor
    var debounceTimer = null;
    var CEDULA_DEBOUNCE_MS = 400;

    function _formatEstado(estado) {
      // Normalizar estados legacy (A/activo, R/retirado) que la BD trae del Excel
      var e = (estado || '').toLowerCase();
      if (e === 'a' || e === 'act' || e === 'activo') return 'Activo';
      if (e === 'r' || e === 'ret' || e === 'retirado') return 'Retirado';
      if (e === 'incapacitado') return 'Incapacitado';
      if (e === 'vacaciones') return 'Vacaciones';
      if (e === 'permiso') return 'Permiso';
      if (e === 'maternidad') return 'Maternidad';
      if (e === 'paternidad') return 'Paternidad';
      if (e === 'luto') return 'Luto';
      return estado ? (estado.charAt(0).toUpperCase() + estado.slice(1)) : 'Sin estado';
    }

    function showCedulaWarning(personal) {
      warningActive = true;
      cedulaField.classList.add('ct-cedula-field--warning');
      var nombre = ((personal.nombres || '') + ' ' + (personal.apellidos || '')).trim() || '(sin nombre)';
      cedulaWarningMsg.textContent =
        'Cédula ya registrada — Trabajador encontrado: ' + nombre +
        ' (CC ' + personal.cedula + ', Estado: ' + _formatEstado(personal.estado) + ').' +
        ' Verifica antes de continuar.';
      cedulaWarning.hidden = false;
    }
    function hideCedulaWarning() {
      warningActive = false;
      cedulaField.classList.remove('ct-cedula-field--warning');
      cedulaWarningMsg.textContent = '';
      cedulaWarning.hidden = true;
    }

    async function checkCedulaExact(cedulaVal) {
      if (!cedulaVal) { hideCedulaWarning(); return; }
      if (cedulaVal === lastCheckedCedula) return;  // ya validado este valor
      lastCheckedCedula = cedulaVal;
      try {
        var r = await window.electronAPI.ghGetPersonalByCedula({
          companyName: self.companyName,
          cedula: cedulaVal
        });
        if (r && r.success && r.data && r.data.personal) {
          showCedulaWarning(r.data.personal);
        } else {
          hideCedulaWarning();
        }
      } catch (e) {
        // Falla silenciosa: no bloquear al user si la red/BD tiene un traspié
        hideCedulaWarning();
      }
    }

    cedulaInput.addEventListener('input', function () {
      // Cualquier cambio → resetear caché y warning
      hideCedulaWarning();
      lastCheckedCedula = '';
      if (debounceTimer) clearTimeout(debounceTimer);
      var val = cedulaInput.value.trim();
      if (!val) return;  // cédula vacía → no validar
      debounceTimer = setTimeout(function () { checkCedulaExact(val); }, CEDULA_DEBOUNCE_MS);
    });
    cedulaInput.addEventListener('blur', function () {
      // Validación final al salir del campo (sin debounce)
      if (debounceTimer) { clearTimeout(debounceTimer); debounceTimer = null; }
      var val = cedulaInput.value.trim();
      if (!val) { hideCedulaWarning(); return; }
      checkCedulaExact(val);
    });

    backdrop.querySelector('[data-action="submit"]').onclick = async function () {
      var form = backdrop.querySelector('#ct-create-form');
      if (!form.checkValidity()) { form.reportValidity(); return; }
      var cedulaVal = form.cedula.value.trim();

      // Construir el formData UNA sola vez (fuente única de verdad)
      var formData = {
        nombres:       form.nombres.value.trim(),
        apellidos:     form.apellidos.value.trim(),
        cedula:        form.cedula.value.trim() || null,
        telefono:      form.telefono.value.trim() || null,
        cargo:         form.cargo.value.trim(),
        salario:       form.salario.value ? Number(form.salario.value) : null,
        fechaIngreso:  self._inputDateToIso(form.fechaIngreso.value),
        sedeId:        form.sedeId.value || null,
        empresaUsuaria: form.empresaUsuaria.value.trim() || null
      };

      // 📦767 · Doble validación en submit (carrera-safe)
      // Si el user dejó el form abierto mucho tiempo, otro proceso pudo haber
      // creado un bp-id con esa cédula. Re-consultamos antes de avanzar.
      if (cedulaVal) {
        try {
          var r2 = await window.electronAPI.ghGetPersonalByCedula({
            companyName: self.companyName,
            cedula: cedulaVal
          });
          if (r2 && r2.success && r2.data && r2.data.personal) {
            var bpEncontrado = r2.data.personal;
            // 📦767 · I-103.A1.0-E-frontend · Bifurcación según estado del BP
            if (bpEncontrado.estado === 'retirado') {
              // BP retirado → modal de decisión (Reingreso / Recontratar / Corregir / Cancelar)
              showCedulaWarning(bpEncontrado);
              self._openRecontratacionDecisionModal(bpEncontrado, formData, function () {
                if (cedulaInput) { cedulaInput.focus(); cedulaInput.select(); }
              });
            } else {
              // BP activo (u otro) → modal de advertencia actual (bloqueante)
              showCedulaWarning(bpEncontrado);
              self._openCedulaWarningModal(cedulaInput, bpEncontrado, function () {
                if (cedulaInput) { cedulaInput.focus(); cedulaInput.select(); }
              });
            }
            return;  // ← bloquea el submit
          }
        } catch (e) {
          // Si falla la verificación, dejamos pasar (no bloquear por error de transporte)
        }
      }

      close();
      self._create(formData);
    };
  }

  // 📦767 · Modal de advertencia cuando la cédula ya está registrada.
  // Primera barrera UI. NO ofrece re-vincular todavía — esa acción requiere
  // la Fase 1 del backend (decidir explícitamente entre NO EXISTE / RETIRADO / ACTIVO).
  // Solo permite corregir la cédula o cancelar la operación.
  _openCedulaWarningModal(cedulaInput, existingPersonal, onCorregir) {
    var self = this;
    var nombre = ((existingPersonal.nombres || '') + ' ' + (existingPersonal.apellidos || '')).trim() || '(sin nombre)';
    var estadoFmt = (function () {
      var e = (existingPersonal.estado || '').toLowerCase();
      if (e === 'a' || e === 'act' || e === 'activo') return 'Activo';
      if (e === 'r' || e === 'ret' || e === 'retirado') return 'Retirado';
      return existingPersonal.estado ? (existingPersonal.estado.charAt(0).toUpperCase() + existingPersonal.estado.slice(1)) : 'Sin estado';
    })();
    var cargoFmt = existingPersonal.cargo || '—';

    var html =
      '<div class="ct-modal-backdrop" id="ct-cedula-warn-backdrop">' +
        '<div class="ct-modal ct-modal--warning" role="alertdialog" aria-modal="true" aria-labelledby="ct-cedula-warn-title" style="max-width:520px;">' +
          '<div class="ct-modal__head ct-modal__head--warning">' +
            '<div>' +
              '<h2 class="ct-modal__title" id="ct-cedula-warn-title">' +
                '<i class="fas fa-exclamation-triangle"></i> Cédula ya registrada' +
              '</h2>' +
              '<p class="ct-modal__sub">No se puede iniciar este proceso con esta cédula</p>' +
            '</div>' +
            '<button class="ct-modal__close" type="button" data-action="close" aria-label="Cerrar">×</button>' +
          '</div>' +
          '<div class="ct-modal__body">' +
            '<div class="ct-cedula-warn-card">' +
              '<div class="ct-cedula-warn-card__row"><span class="ct-cedula-warn-card__label">Trabajador encontrado:</span><span class="ct-cedula-warn-card__value">' + this._escHtml(nombre) + '</span></div>' +
              '<div class="ct-cedula-warn-card__row"><span class="ct-cedula-warn-card__label">Cédula:</span><span class="ct-cedula-warn-card__value">' + this._escHtml(existingPersonal.cedula) + '</span></div>' +
              '<div class="ct-cedula-warn-card__row"><span class="ct-cedula-warn-card__label">Estado:</span><span class="ct-cedula-warn-card__value">' + this._escHtml(estadoFmt) + '</span></div>' +
              '<div class="ct-cedula-warn-card__row"><span class="ct-cedula-warn-card__label">Cargo:</span><span class="ct-cedula-warn-card__value">' + this._escHtml(cargoFmt) + '</span></div>' +
            '</div>' +
            '<p class="ct-cedula-warn-msg">Verifica que la cédula corresponda al trabajador que estás contratando. Si se trata de un registro equivocado, corrige la cédula.</p>' +
          '</div>' +
          '<div class="ct-modal__foot">' +
            '<button class="ct-btn ct-btn--ghost" type="button" data-action="cancel">Cancelar</button>' +
            '<button class="ct-btn ct-btn--primary" type="button" data-action="corregir"><i class="fas fa-pen"></i> Corregir cédula</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    var wrap = document.createElement('div');
    wrap.innerHTML = html;
    var backdrop = wrap.firstChild;
    document.body.appendChild(backdrop);

    function closeWarn() { if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop); }

    backdrop.querySelector('.ct-modal__close').onclick = closeWarn;
    backdrop.querySelector('[data-action="cancel"]').onclick = closeWarn;
    backdrop.querySelector('[data-action="corregir"]').onclick = function () {
      closeWarn();
      if (typeof onCorregir === 'function') onCorregir();
    };
    backdrop.onclick = function (e) { if (e.target === backdrop) closeWarn(); };
  }

  // 📦767 · I-103.A1.0-E-frontend · Modal de decisión cuando se detecta un BP RETIRADO
  // Ofrece 4 acciones: Reingreso, Recontratar, Corregir, Cancelar.
  // - Reingreso: gh:cambiar-estado (1.0-D-1) → reactiva el bp SIN crear CT
  // - Recontratar: gh:recontratar-personal (a6cba571 refactor) → crea CT + reactiva + inserta RECONTRATACION
  // - Corregir: cierra modal + enfoca el input de cédula
  // - Cancelar: cierra modal sin acciones
  // El formData se pasa para construir contratacionData del mismo formulario actual
  // (sin duplicar la fuente de verdad: nombres, cargo, salario, sede, etc. vienen del form).
  _openRecontratacionDecisionModal(personal, formData, onCorregir) {
    var self = this;
    var nombre = ((personal.nombres || '') + ' ' + (personal.apellidos || '')).trim() || '(sin nombre)';
    var fechaRetiroFmt = personal.fecha_retiro ? self._fmtDate(personal.fecha_retiro) : '—';
    var cargoFmt = personal.cargo || '—';

    var html =
      '<div class="ct-modal-backdrop" id="ct-recontratacion-backdrop">' +
        '<div class="ct-modal ct-modal--warning" role="alertdialog" aria-modal="true" aria-labelledby="ct-recontratacion-title" style="max-width:560px;">' +
          '<div class="ct-modal__head ct-modal__head--warning">' +
            '<div>' +
              '<h2 class="ct-modal__title" id="ct-recontratacion-title">' +
                '<i class="fas fa-user-clock"></i> Trabajador retirado' +
              '</h2>' +
              '<p class="ct-modal__sub">Esta persona requiere una decisión explícita</p>' +
            '</div>' +
            '<button class="ct-modal__close" type="button" data-action="close" aria-label="Cerrar">×</button>' +
          '</div>' +
          '<div class="ct-modal__body">' +
            '<div class="ct-cedula-warn-card">' +
              '<div class="ct-cedula-warn-card__row"><span class="ct-cedula-warn-card__label">Trabajador:</span><span class="ct-cedula-warn-card__value">' + self._escHtml(nombre) + '</span></div>' +
              '<div class="ct-cedula-warn-card__row"><span class="ct-cedula-warn-card__label">Cédula:</span><span class="ct-cedula-warn-card__value">' + self._escHtml(personal.cedula) + '</span></div>' +
              '<div class="ct-cedula-warn-card__row"><span class="ct-cedula-warn-card__label">Retirado desde:</span><span class="ct-cedula-warn-card__value">' + self._escHtml(fechaRetiroFmt) + '</span></div>' +
              '<div class="ct-cedula-warn-card__row"><span class="ct-cedula-warn-card__label">Cargo anterior:</span><span class="ct-cedula-warn-card__value">' + self._escHtml(cargoFmt) + '</span></div>' +
            '</div>' +
            '<p class="ct-cedula-warn-msg">Elige una opción:</p>' +
          '</div>' +
          '<div class="ct-modal__foot" style="flex-wrap:wrap;gap:0.5rem;">' +
            '<button class="ct-btn ct-btn--ghost" type="button" data-action="cancel"><i class="fas fa-times"></i> Cancelar</button>' +
            '<button class="ct-btn ct-btn--ghost" type="button" data-action="corregir"><i class="fas fa-pen"></i> Corregir cédula</button>' +
            '<button class="ct-btn ct-btn--success" type="button" data-action="reingreso"><i class="fas fa-user-check"></i> Reingresar (sin nueva CT)</button>' +
            '<button class="ct-btn ct-btn--primary" type="button" data-action="recontratar"><i class="fas fa-file-contract"></i> Recontratar (con nueva CT)</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    var wrap = document.createElement('div');
    wrap.innerHTML = html;
    var backdrop = wrap.firstChild;
    document.body.appendChild(backdrop);

    function closeModal() { if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop); }

    backdrop.querySelector('.ct-modal__close').onclick = closeModal;
    backdrop.querySelector('[data-action="cancel"]').onclick = closeModal;
    backdrop.querySelector('[data-action="corregir"]').onclick = function () {
      closeModal();
      if (typeof onCorregir === 'function') onCorregir();
    };
    backdrop.querySelector('[data-action="reingreso"]').onclick = async function () {
      closeModal();
      // 📦767 · Reingreso: SOLO gh:cambiar-estado (1.0-D-1) → reactiva bp + inserta evento REINGRESO. NO crea CT.
      try {
        var r = await window.electronAPI.ghCambiarEstado({
          personalId: personal.id,
          estado: 'activo',
          notas: 'Reingreso desde UI de contratación'
        });
        if (r && r.success) {
          self._toast.success('Trabajador reactivado (sin nueva CT)');
          await self._loadContrataciones();
        } else {
          self._toast.error('Error', ((r && r.error && r.error.message) || 'desconocido'));
        }
      } catch (e) {
        self._toast.error('Error', e.message);
      }
    };
    backdrop.querySelector('[data-action="recontratar"]').onclick = async function () {
      closeModal();
      // 📦767 · Recontratar: gh:recontratar-personal (a6cba571) con contratacionData del mismo formulario
      // (sin duplicar la fuente de verdad: los campos vienen de formData ya construido en submit)
      var contratacionData = {
        nombres:       formData.nombres,
        apellidos:     formData.apellidos,
        cedula:        formData.cedula,
        telefono:      formData.telefono,
        cargo:         formData.cargo,
        salario:       formData.salario,
        fechaIngreso:  formData.fechaIngreso,
        sedeId:        formData.sedeId,
        empresaUsuaria: formData.empresaUsuaria
      };
      try {
        var r2 = await window.electronAPI.ghRecontratarPersonal({
          companyName: self.companyName,
          bpId: personal.id,
          contratacionData: contratacionData,
          motivo: 'Recontratación desde UI de contratación'
        });
        if (r2 && r2.success) {
          self._toast.success('Recontratación exitosa', 'CT: ' + r2.data.contratacionId);
          await self._loadContrataciones();
        } else {
          self._toast.error('Error', ((r2 && r2.error && r2.error.message) || 'desconocido'));
        }
      } catch (e) {
        self._toast.error('Error', e.message);
      }
    };
    backdrop.onclick = function (e) { if (e.target === backdrop) closeModal(); };
  }

  async _create(data) {
    var self = this;
    try {
      var r = await window.electronAPI.ghCreateContratacion({ companyName: this.companyName, data: data });
      if (r && r.success) {
        this._toast.success('Proceso de contratación iniciado');
        await this._loadContrataciones();
      } else {
        this._toast.error('Error', ((r && r.error && r.error.message) || 'desconocido'));
      }
    } catch (e) {
      this._toast.error('Error', e.message);
    }
  }

  // ─── Modal: Detalle de Contratación (6 pasos) ───
  async _openDetailModal(id) {
    var c = this.contrataciones.find(function (x) { return x.id === id; });
    if (!c) { this._toast.error('Contratación no encontrada'); return; }
    var self = this;

    // Soportes del pipeline (memo, orden de exámenes, etc.) — 1 llamada, agrupada por paso
    c._soportesPorPaso = {};
    try {
      var rs = await window.electronAPI.ghListarSoportesContratacion({ companyName: this.companyName, contratacionId: id });
      if (rs && rs.success && rs.data && rs.data.soportes) {
        rs.data.soportes.forEach(function (s) {
          if (!c._soportesPorPaso[s.pasoNum]) c._soportesPorPaso[s.pasoNum] = [];
          c._soportesPorPaso[s.pasoNum].push(s);
        });
      }
    } catch (e) { console.warn('[Contratacion] No se pudieron cargar soportes:', e.message); }

    // Documentos de Firma Electrónica (para el paso 4 — la evidencia digital ya
    // generada/firmada por el candidato). Solo si hay bp vinculado.
    c._documentosFirma = [];
    if (c.trabajadorId) {
      try {
        var rd = await window.electronAPI.ghListDocumentos({ companyName: this.companyName, trabajadorId: c.trabajadorId });
        if (rd && rd.success && rd.data && rd.data.documentos) {
          c._documentosFirma = rd.data.documentos;
        }
      } catch (e) { console.warn('[Contratacion] No se pudieron cargar documentos de firma:', e.message); }
    }

    var sedeNombre = c.sedeId && this.sedesById[c.sedeId] ? this.sedesById[c.sedeId].nombre : (c.sedeId || '—');
    var nombre = ((c.nombres || '') + ' ' + (c.apellidos || '')).trim() || 'Sin nombre';

    // 📦1228 · El estado es un badge del sistema (el mismo de
    // Selección), no un color suelto.
    var badgeTone = { 'en_proceso': 'blue', 'completado': 'green', 'cancelado': 'red' }[c.estado] || 'slate';
    var badgeLabel = { 'en_proceso': 'En proceso', 'completado': 'Completado', 'cancelado': 'Cancelado' }[c.estado] || c.estado;
    var chips = '<span class="selg-chip selg-chip--cargo">' + this._escHtml(c.cargo || '—') + '</span>' +
      '<span class="selg-badge selg-badge--' + badgeTone + '">' + this._escHtml(badgeLabel) + '</span>' +
      (sedeNombre && sedeNombre !== '—' ? '<span class="selg-badge selg-badge--slate">' + this._escHtml(sedeNombre) + '</span>' : '');

    // 📦1228 · El detalle es un EXPEDIENTE: la misma estructura del
    // expediente de Selección (cabecera con avatar, avance, contacto y
    // linea de tiempo). La linea de tiempo scrollea por dentro y el
    // expediente no crece con cada paso.
    var html =
      '<div class="selg-exp" id="ct-detail-backdrop" role="dialog" aria-modal="true" aria-label="Detalle del proceso de contratación">' +
        '<div class="selg-exp__inner">' +
          '<div class="selg-det">' +
            '<div class="selg-det__head">' +
              '<span class="selg-av selg-av--lg">' + this._escHtml(this._initials(c.nombres, c.apellidos)) + '</span>' +
              '<span>' +
                '<span class="selg-det__n">' + this._escHtml(nombre) + '</span>' +
                '<span class="selg-det__chips">' + chips + '</span>' +
              '</span>' +
              '<button type="button" class="selg-det__volver" data-action="close">Cerrar</button>' +
            '</div>' +
            '<div class="selg-det__avance">' + this._puntosContratacion(c) + '</div>' +
            '<div class="selg-contact">' + this._contactoChips(c) + '</div>' +
            '<div class="selg-tl" id="ct-steps-body"></div>' +
            '<div class="selg-actions">' +
              (c.estado !== 'cancelado' ?
                '<button class="selg-btn selg-btn--ghost" type="button" data-action="cancel-ct">' + this._icoBan() + 'Cancelar Contratación</button>' :
                '') +
              '<button class="selg-btn selg-btn--primary" type="button" data-action="close">Cerrar</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    var wrap = document.createElement('div');
    wrap.innerHTML = html;
    var backdrop = wrap.firstChild;
    document.body.appendChild(backdrop);

    var close = function () { if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop); };
    // 📦1228 · Hay dos botones de cierre (el "Cerrar" de la cabecera
    // y el del pie): los dos cierran.
    backdrop.querySelectorAll('[data-action="close"]').forEach(function (b) { b.onclick = close; });
    backdrop.onclick = function (e) { if (e.target === backdrop) close(); };
    var cancelBtn = backdrop.querySelector('[data-action="cancel-ct"]');
    if (cancelBtn) cancelBtn.onclick = function () { close(); self._openCancelConfirm(c.id, (c.nombres || '') + ' ' + (c.apellidos || '')); };

    var body = backdrop.querySelector('#ct-steps-body');
    body._ctData = c;
    body.innerHTML = this._renderPasos(c);
    this._wireSoportes(body, c);
    this._wirePasos(body, c);
  }

  // Eventos de los pasos: cabecera expande + botón completar.
  // Se reconecta en cada refresco porque _refreshContratacionUI reescribe el body.
  _wirePasos(body, c) {
    var self = this;
    body.querySelectorAll('.ct-step').forEach(function (step) {
      var pasoNum = parseInt(step.getAttribute('data-paso'), 10);
      var boolKey = self._pasoBoolKey(pasoNum);
      var isDone = c[boolKey] === 1;
      var header = step.querySelector('.ct-step__head');
      if (header) {
        header.style.cursor = (c.estado !== 'cancelado') ? 'pointer' : 'default';
        header.onclick = function () {
          if (c.estado === 'cancelado') return;
          if (isDone) return; // no expandir pasos ya completados
          step.classList.toggle('ct-step--expanded');
        };
      }
      // 📦1138 · El enlace a la ficha del trabajador (solo en el paso 5).
      var fichaBtn = step.querySelector('[data-action="ir-ficha"]');
      if (fichaBtn) {
        fichaBtn.onclick = function () {
          var tid = fichaBtn.getAttribute('data-trabajador-id');
          if (!tid) return;
          // 📦1138 · Se cierra el modal del pipeline: si no, la ficha queda
          // tapada detrás del modal.
          // 📦1228 · El detalle ya no es un ".ct-modal-backdrop": es el
          // expediente (".selg-exp") con su propio id.
          var backdrop = document.querySelector('#ct-detail-backdrop');
          if (backdrop && backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
          // El home valida el destino (es una vista transversal).
          window.dispatchEvent(new CustomEvent('gh-shell-navigate', {
            detail: { view: 'trabajador-detalle', personalId: tid }
          }));
        };
      }
      var submitBtn = step.querySelector('[data-action="marcar-paso"]');
      if (submitBtn) {
        submitBtn.onclick = function () {
          var fechaInput = step.querySelector('input[name="fecha"]');
          var notasInput = step.querySelector('textarea[name="notas"]');
          var fechaVal = fechaInput ? fechaInput.value : '';
          var notasVal = notasInput ? notasInput.value : '';
          var extraField = step.querySelector('input[name="ips"]');
          var ipsVal = extraField ? extraField.value : null;
          var payload = {
            contratacionId: c.id,
            pasoNum: pasoNum,
            fecha: fechaVal ? self._inputDateToIso(fechaVal) : null,
            notas: notasVal || null
          };
          if (ipsVal !== null) payload.fecha = fechaVal ? self._inputDateToIso(fechaVal) : null; // ips se guarda en notas como contexto si hace falta
          // NOTA: el backend gh:marcar-paso solo persiste fecha+notas. Si el paso es
          // Exámenes Médicos, también guardamos el nombre de la IPS en notas (sufijo).
          if (pasoNum === 3 && ipsVal) {
            payload.notas = (notasVal ? (notasVal + ' · ') : '') + 'IPS: ' + ipsVal;
          }
          // No se cierra la ventana: se confirma y se refresca en el mismo sitio
          // para que la marca de completado se vea sin salir y volver a entrar.
          self._marcarPaso(payload, submitBtn);
        };
      }
    });
  }

  _pasoBoolKey(n) { return ['', 'memoRecibido', 'contactoRealizado', 'examenesProgramados', 'documentosFirmados', 'afiliacionesCompletadas', 's400Activado'][n]; }
  _pasoFechaKey(n) { return ['', 'memoFecha', 'contactoFecha', 'examenesFecha', 'documentosFecha', 'afiliacionesFecha', 's400Fecha'][n]; }
  _pasoNotasKey(n) { return ['', 'memoNotas', 'contactoNotas', 'examenesNotas', 'documentosNotas', 'afiliacionesNotas', 's400Notas'][n]; }

  _renderPasos(c) {
    var self = this;
    return ContratacionComponent.PASOS.map(function (p) {
      var isDone = c[self._pasoBoolKey(p.num)] === 1;
      var fecha = c[self._pasoFechaKey(p.num)];
      var notas = c[self._pasoNotasKey(p.num)];
      var isCurrent = c.pasoActual === p.num && !isDone;
      var isCanceled = c.estado === 'cancelado';

      var cls = 'ct-step';
      if (isDone) cls += ' ct-step--done';
      else if (isCurrent) cls += ' ct-step--current';
      else cls += ' ct-step--pending';

      // 📦1228 · El punto y el badge usan el mismo sistema de Selección.
      var numHtml = isDone ? self._icoCheck() : (isCurrent ? self._icoReloj() : String(p.num));
      var badge = isDone
        ? '<span class="selg-badge selg-badge--green">Completado</span>'
        : (isCurrent ? '<span class="selg-badge selg-badge--amber">Pendiente</span>' : '');

      var meta = '';
      if (isDone && fecha) meta = '<div class="ct-step__meta">' + self._icoCalendario() + ' Fecha: ' + self._fmtDate(fecha) + '</div>';
      if (notas && isDone) meta += '<div class="ct-step__meta ct-step__meta--neutral">' + self._icoNota() + ' ' + self._escHtml(notas) + '</div>';

      // Solo expandir pasos NO completados Y no cancelados
      var expandible = (!isDone && !isCanceled);
      var fechaInputId = 'ct-step-' + p.num + '-fecha';
      var notasInputId = 'ct-step-' + p.num + '-notas';
      var ipsInputId = 'ct-step-' + p.num + '-ips';

      var expand = '';
      if (expandible) {
        var defaultFecha = fecha ? self._isoToInputDate(fecha) : self._todayIso();
        // Regla: sin evidencia no se puede completar. En paso 4 la evidencia puede ser
        // un documento FIRMADO de Firma Electrónica (digital) o un soporte manual.
        var soportesDelPaso = (c._soportesPorPaso && c._soportesPorPaso[p.num]) || [];
        var firmadosP4 = (p.num === 4) ? (c._documentosFirma || []).filter(function (d) { return d.estado === 'firmado'; }).length : 0;
        var sinEvidencia = soportesDelPaso.length === 0 && firmadosP4 === 0;
        var hintSinEvidencia = (p.num === 4)
          ? 'Firmá un documento en Firma Electrónica o adjuntá un soporte manual para poder completar este paso.'
          : 'Adjuntá al menos un soporte para poder completar este paso.';
        // 📦1228 · Los campos usan el mismo formulario del
        // expediente de Selección (".selg-field"): el proceso se completa
        // con el mismo lenguaje que el resto de la pantalla.
        expand = '<div class="ct-step__expand">' +
          '<div class="ct-step__expand-row">' +
            '<div class="selg-field"><label>Fecha</label><input type="date" name="fecha" id="' + fechaInputId + '" value="' + defaultFecha + '" /></div>' +
            (p.num === 3 ? '<div class="selg-field"><label>IPS</label><input type="text" name="ips" id="' + ipsInputId + '" placeholder="Ej: IPS Compensar" /></div>' : '<div></div>') +
          '</div>' +
          '<div class="selg-field"><label>Notas</label><textarea name="notas" id="' + notasInputId + '" rows="2" placeholder="Registrar detalles del paso...">' + self._escHtml(notas || '') + '</textarea></div>' +
          '<div class="ct-step__expand-actions">' +
            (sinEvidencia
              ? '<span class="ct-step__require-soporte">' + self._icoClip() + ' ' + hintSinEvidencia + '</span>'
              : '<button class="ct-btn ct-btn--success ct-btn--small" type="button" data-action="marcar-paso">' + self._icoCheckGrande() + ' Marcar como completado</button>') +
          '</div>' +
        '</div>';
      }

      // 📦1228 · El paso es una LINEA DE TIEMPO (la del expediente
      // de Selección): punto con estado, fecha, titulo y badge. Debajo
      // sigue el contenido (la evidencia, los documentos, el formulario).
      return '<div class="' + cls + ' selg-tl__item" data-paso="' + p.num + '">' +
        '<span class="selg-tl__dot selg-tl__dot--' + (isDone ? 'done' : (isCurrent ? 'cur' : 'todo')) + '" title="' +
          self._escHtml('Paso ' + p.num + ' de ' + ContratacionComponent.PASOS.length + ' · ' + p.label + ' · ' +
            (isDone ? 'hecho' : (isCurrent ? 'paso actual' : 'pendiente'))) + '">' + numHtml + '</span>' +
        '<span class="selg-tl__date">' + (fecha ? self._escHtml(self._fechaCorta(fecha)) : '&nbsp;') + '</span>' +
        '<div class="ct-step__body">' +
          '<div class="ct-step__head">' +
            '<b class="ct-step__title">' + self._icoPaso(p.num) + ' ' + self._escHtml(p.label) + '</b>' +
            badge +
          '</div>' +
          '<span class="ct-step__desc">' + self._escHtml(p.desc) + '</span>' +
          meta +
          expand +
          (p.num === 4 ? self._renderDocumentosFirma(c) : '') +
          (p.num === 5 ? self._renderEnlaceFicha(c) : '') +
          self._renderSoportes(c, p.num, isCanceled) +
        '</div>' +
      '</div>';
    }).join('');
  }

  // 📦1138 · El paso 5 (Afiliaciones) es la costura entre los dos módulos:
  // la MARCA vive en el pipeline (módulo 1) y el DATO vive en la ficha
  // del trabajador. Desde acá se abre esa ficha (que ya existía como
  // componente pero nadie montaba).
  _renderEnlaceFicha(c) {
    if (!c.trabajadorId) {
      return '<div class="ct-step__meta ct-step__meta--neutral" style="margin-top:0.35rem;">' +
        '<i class="fas fa-id-card"></i> Sin ficha: vinculá la cédula al crear la contratación.</div>';
    }
    return '<div class="ct-step__meta ct-step__meta--neutral" style="margin-top:0.35rem;">' +
      '<button class="ct-btn ct-btn--ghost ct-btn--small" type="button" data-action="ir-ficha" ' +
        'data-trabajador-id="' + this._escHtml(c.trabajadorId) + '">' +
        '<i class="fas fa-user"></i> Ir a la ficha del trabajador</button></div>';
  }

  // ─── Documentos de Firma Electrónica (solo paso 4, solo lectura) ───
  _renderDocumentosFirma(c) {
    var self = this;
    var docs = c._documentosFirma || [];

    if (!c.trabajadorId) {
      return '<div class="ct-firma-docs ct-firma-docs--empty">' +
        '<div class="ct-soportes__head"><span class="ct-soportes__label"><i class="fas fa-file-signature"></i> Documentos de Firma Electrónica</span></div>' +
        '<div class="ct-soportes__empty">Vinculá la cédula al crear la contratación para ver los documentos de Firma Electrónica aquí.</div>' +
      '</div>';
    }

    var estadoMeta = {
      'firmado':         { label: 'Firmado',   cls: 'ct-firma-doc__badge--ok' },
      'pendiente':       { label: 'Pendiente', cls: 'ct-firma-doc__badge--muted' },
      'esperando_firma': { label: 'En proceso', cls: 'ct-firma-doc__badge--pending' },
      'rechazado':       { label: 'Rechazado', cls: 'ct-firma-doc__badge--danger' },
      'expirado':        { label: 'Expirado',  cls: 'ct-firma-doc__badge--muted' },
      'anulado':         { label: 'Anulado',   cls: 'ct-firma-doc__badge--danger' }
    };

    var items = docs.map(function (d) {
      var meta = estadoMeta[d.estado] || estadoMeta['pendiente'];
      var puedeAbrir = !!d.rutaArchivo;
      return '<div class="ct-firma-doc" data-doc-id="' + self._escHtml(d.id) + '">' +
        '<i class="fas fa-file-signature ct-firma-doc__icon"></i>' +
        '<span class="ct-firma-doc__name" title="' + self._escHtml(d.titulo) + '">' + self._escHtml(d.titulo) + '</span>' +
        '<span class="ct-firma-doc__badge ' + meta.cls + '">' + meta.label + '</span>' +
        (puedeAbrir
          ? '<button class="ct-soporte__btn" type="button" data-doc-action="abrir" title="Abrir documento"><i class="fas fa-up-right-from-square"></i></button>'
          : '') +
      '</div>';
    }).join('');

    var firmados = docs.filter(function (d) { return d.estado === 'firmado'; }).length;
    var resumen = docs.length === 0
      ? '<div class="ct-soportes__empty">Sin documentos generados aún. Generalos desde Firma Electrónica.</div>'
      : '';

    return '<div class="ct-firma-docs">' +
      '<div class="ct-soportes__head">' +
        '<span class="ct-soportes__label"><i class="fas fa-file-signature"></i> Documentos de Firma Electrónica (' + firmados + ' firmado' + (firmados === 1 ? '' : 's') + ')</span>' +
      '</div>' +
      '<div class="ct-firma-docs__list">' + items + resumen + '</div>' +
    '</div>';
  }

  // ─── Soportes (evidencias) por paso ───
  _renderSoportes(c, pasoNum, isCanceled) {
    var self = this;
    var lista = (c._soportesPorPaso && c._soportesPorPaso[pasoNum]) || [];
    var items = lista.map(function (s) {
      var kb = s.tamanoBytes ? (s.tamanoBytes / 1024) : 0;
      var tam = kb >= 1024 ? (kb / 1024).toFixed(1) + ' MB' : Math.max(1, Math.round(kb)) + ' KB';
      return '<div class="ct-soporte" data-soporte-id="' + self._escHtml(s.id) + '">' +
        '<i class="fas fa-paperclip ct-soporte__icon"></i>' +
        '<span class="ct-soporte__name" title="' + self._escHtml(s.nombreArchivo) + '">' + self._escHtml(s.nombreArchivo) + '</span>' +
        '<span class="ct-soporte__size">' + tam + '</span>' +
        '<button class="ct-soporte__btn" type="button" data-sop-action="abrir" title="Abrir"><i class="fas fa-up-right-from-square"></i></button>' +
        '<button class="ct-soporte__btn ct-soporte__btn--danger" type="button" data-sop-action="eliminar" title="Eliminar"><i class="fas fa-trash"></i></button>' +
      '</div>';
    }).join('');
    var empty = lista.length === 0 ? '<div class="ct-soportes__empty">Sin soportes adjuntos</div>' : '';
    return '<div class="ct-soportes" data-paso-soportes="' + pasoNum + '">' +
      '<div class="ct-soportes__head">' +
        '<span class="ct-soportes__label"><i class="fas fa-folder-open"></i> Soportes' + (lista.length ? ' (' + lista.length + ')' : '') + '</span>' +
        (isCanceled ? '' : '<button class="ct-btn ct-btn--ghost ct-btn--small" type="button" data-sop-action="subir"><i class="fas fa-paperclip"></i> Adjuntar</button>') +
      '</div>' +
      '<div class="ct-soportes__list">' + items + empty + '</div>' +
    '</div>';
  }

  // Recarga solo la sección de soportes de un paso dentro del modal abierto
  async _refreshSoportes(c, pasoNum, modalBody) {
    try {
      var rs = await window.electronAPI.ghListarSoportesContratacion({ companyName: this.companyName, contratacionId: c.id });
      if (rs && rs.success && rs.data && rs.data.soportes) {
        c._soportesPorPaso = {};
        rs.data.soportes.forEach(function (s) {
          if (!c._soportesPorPaso[s.pasoNum]) c._soportesPorPaso[s.pasoNum] = [];
          c._soportesPorPaso[s.pasoNum].push(s);
        });
      }
    } catch (e) { console.warn('[Contratacion] refresh soportes:', e.message); }
    var zone = modalBody.querySelector('[data-paso-soportes="' + pasoNum + '"]');
    if (zone) {
      var tmp = document.createElement('div');
      tmp.innerHTML = this._renderSoportes(c, pasoNum, c.estado === 'cancelado');
      zone.replaceWith(tmp.firstChild);
    }
  }

  // Refresca TODO después de una mutación (subir doc, eliminar doc, marcar paso):
  // 1) Recarga la lista de contrataciones desde el backend (esto re-renderiza la card
  //    del background con la barra de progreso actualizada).
  // 2) Si hay un modal de detalle abierto, actualiza su body con datos frescos del
  //    objeto nuevo (en lugar de crear un modal nuevo apilado).
  // 3) Preserva los caches `_soportesPorPaso` y `_documentosFirma` del modal viejo
  //    en el objeto nuevo (porque la API list-soportes ya los refrescó vía
  //    _refreshSoportes en el flujo de subir/eliminar).
  async _refreshContratacionUI(c, opts) {
    var self = this;
    if (!c) return;
    var id = c.id;
    var forcedExpand = opts && opts.expandPaso;
    // Preservar caches del objeto viejo (que se va a descartar al reasignar this.contrataciones)
    var oldSoportes = c._soportesPorPaso;
    var oldDocsFirma = c._documentosFirma;

    // Preservar la sección abierta y lo escrito antes de reescribir el modal,
    // para que el documento nuevo se vea sin salir y volver a entrar.
    var existingBackdrop = document.querySelector('#ct-detail-backdrop');
    var openBody = existingBackdrop ? existingBackdrop.querySelector('#ct-steps-body') : null;
    var openPaso = null;
    var draftVals = null;
    if (openBody) {
      var openStep = openBody.querySelector('.ct-step--expanded[data-paso]');
      if (openStep) {
        openPaso = parseInt(openStep.getAttribute('data-paso'), 10);
        var fI = openStep.querySelector('input[name="fecha"]');
        var nI = openStep.querySelector('textarea[name="notas"]');
        var ipsI = openStep.querySelector('input[name="ips"]');
        draftVals = {
          fecha: fI ? fI.value : '',
          notas: nI ? nI.value : '',
          ips: ipsI ? ipsI.value : null
        };
      }
    }

    await this._loadContrataciones();

    var cFresh = this.contrataciones.find(function (x) { return x.id === id; });
    if (!cFresh) return;
    // Restaurar caches si los teníamos
    if (oldSoportes) cFresh._soportesPorPaso = oldSoportes;
    if (oldDocsFirma) cFresh._documentosFirma = oldDocsFirma;

    // Refrescar documentos de firma con datos nuevos para que la regla del
    // paso 4 ("sin evidencia no se puede completar") use información actual.
    if (cFresh.trabajadorId) {
      try {
        var rd = await window.electronAPI.ghListDocumentos({ companyName: this.companyName, trabajadorId: cFresh.trabajadorId });
        if (rd && rd.success && rd.data && rd.data.documentos) {
          cFresh._documentosFirma = rd.data.documentos;
        }
      } catch (e) { console.warn('[Contratacion] refresh documentos firma:', e.message); }
    }

    // Si el modal de detalle está abierto, actualizar su body (no crear uno nuevo)
    if (existingBackdrop) {
      var body = existingBackdrop.querySelector('#ct-steps-body');
      if (body) {
        body._ctData = cFresh;
        body.innerHTML = this._renderPasos(cFresh);
        this._wireSoportes(body, cFresh);
        this._wirePasos(body, cFresh);
        // Decidir qué sección abrir: la forzada (tras adjuntar/completar)
        // tiene prioridad sobre la que estaba abierta.
        var targetPaso = openPaso;
        if (forcedExpand === 'auto') {
          targetPaso = null;
          for (var ap = 1; ap <= 6; ap++) {
            if (cFresh[self._pasoBoolKey(ap)] !== 1) { targetPaso = ap; break; }
          }
        } else if (forcedExpand) {
          targetPaso = forcedExpand;
        }
        // Reabrir la sección objetivo y devolver lo escrito
        if (targetPaso) {
          var newStep = body.querySelector('.ct-step[data-paso="' + targetPaso + '"]');
          if (newStep && !newStep.classList.contains('ct-step--done')) {
            newStep.classList.add('ct-step--expanded');
            if (draftVals && targetPaso === openPaso) {
              var nf = newStep.querySelector('input[name="fecha"]');
              var nn = newStep.querySelector('textarea[name="notas"]');
              var ni = newStep.querySelector('input[name="ips"]');
              if (nf && draftVals.fecha) nf.value = draftVals.fecha;
              if (nn && draftVals.notas !== null && nn.value !== draftVals.notas && !nn.value) nn.value = draftVals.notas;
              if (ni && draftVals.ips !== null) ni.value = draftVals.ips;
            }
          }
        }
      }
    }
  }

  // Wire de botones de soportes (delegación en el body del modal).
  // Se conecta una sola vez por ventana: el body persiste entre refrescos
  // (solo cambia su innerHTML), así que sin esta guarda cada refresco
  // acumulaba una escucha más y las acciones se disparaban repetidas.
  _wireSoportes(body, c) {
    var self = this;
    if (c) body._ctData = c;
    if (body.dataset.sopWired === '1') return;
    body.dataset.sopWired = '1';
    body.addEventListener('click', async function (ev) {
      var live = body._ctData || c;
      // Abrir documento de Firma Electrónica (paso 4)
      var docBtn = ev.target.closest('[data-doc-action="abrir"]');
      if (docBtn) {
        var docEl = docBtn.closest('.ct-firma-doc');
        var docId = docEl ? docEl.getAttribute('data-doc-id') : null;
        if (!docId) return;
        var rDoc = await window.electronAPI.ghAbrirDocumento({ documentoId: docId });
        if (rDoc && !rDoc.success) self._toast.error('No se pudo abrir', ((rDoc.error && rDoc.error.message) || ''));
        return;
      }

      var btn = ev.target.closest('[data-sop-action]');
      if (!btn) return;
      var action = btn.getAttribute('data-sop-action');
      var stepEl = btn.closest('.ct-step');
      var pasoNum = stepEl ? parseInt(stepEl.getAttribute('data-paso'), 10) : null;
      var sopEl = btn.closest('.ct-soporte');
      var soporteId = sopEl ? sopEl.getAttribute('data-soporte-id') : null;

      if (action === 'subir' && pasoNum) {
        if (!live) return;
        btn.disabled = true;
        try {
          var r = await window.electronAPI.ghSubirSoportePaso({ companyName: self.companyName, contratacionId: live.id, pasoNum: pasoNum });
          if (r && r.success && !r.data.canceled) {
            self._toast.success('Soporte adjuntado');
            // Refresca cache de soportes del paso + re-renderiza card de fondo + modal,
            // abriendo la sección del paso para que el papel y el botón se vean juntos
            await self._refreshSoportes(live, pasoNum, body);
            await self._refreshContratacionUI(live, { expandPaso: pasoNum });
          } else if (r && !r.success) {
            self._toast.error('Error', ((r.error && r.error.message) || 'desconocido'));
          }
        } catch (e) { self._toast.error('Error', e.message); }
        btn.disabled = false;
      } else if (action === 'abrir' && soporteId) {
        window.electronAPI.ghAbrirSoportePaso({ soporteId: soporteId }).then(function (r) {
          if (r && !r.success) self._toast.error('No se pudo abrir', ((r.error && r.error.message) || ''));
        });
      } else if (action === 'eliminar' && soporteId) {
        var confirmRef = self._confirmDialog();
        var okDel;
        if (confirmRef) {
          okDel = await confirmRef.confirm({
            title: 'Eliminar soporte',
            message: '¿Eliminar este soporte? El archivo se borra definitivamente del computador.',
            confirmText: 'Eliminar',
            cancelText: 'Cancelar',
            type: 'danger'
          });
        } else {
          okDel = window.confirm('¿Eliminar este soporte? El archivo se borra definitivamente.');
        }
        if (!okDel) return;
        var rd = await window.electronAPI.ghEliminarSoportePaso({ soporteId: soporteId });
        if (rd && rd.success) {
          // Si el backend revirtió el paso (se eliminó el último soporte), hay que
          // re-renderizar todo el pipeline → recargar + actualizar modal actual.
          if (rd.data && rd.data.pasoRevertido) {
            self._toast.warning('Paso ' + rd.data.pasoNum + ' revertido a pendiente', 'se eliminó su último soporte');
            await self._refreshContratacionUI(live);
          } else {
            self._toast.success('Soporte eliminado');
            await self._refreshSoportes(live, pasoNum, body);
            await self._refreshContratacionUI(live);
          }
        } else {
          var code = rd && rd.error && rd.error.code;
          if (code === 'PASO6_NO_REVERTIBLE') {
            self._toast.warning((rd.error && rd.error.message));
          } else {
            self._toast.error('Error', ((rd && rd.error && rd.error.message) || 'desconocido'));
          }
        }
      }
    });
  }

  async _marcarPaso(payload, btn) {
    // La ventana se mantiene abierta para que la marca de completado se vea
    // en el mismo sitio (antes se cerraba y había que salir y volver a entrar).
    if (btn) btn.disabled = true;
    try {
      var r = await window.electronAPI.ghMarcarPaso(payload);
      if (r && r.success) {
        this._toast.success('Paso marcado como completado');
        // Refresca card del background + actualiza el modal actual in-place
        // (en vez de crear uno nuevo, que causaba el bug del "paso sin completar al re-entrar"),
        // abriendo el siguiente paso pendiente para que se note el avance
        var c = this.contrataciones.find(function (x) { return x.id === payload.contratacionId; });
        await this._refreshContratacionUI(c, { expandPaso: 'auto' });
      } else {
        var mpCode = r && r.error && r.error.code;
        if (mpCode === 'SOPORTE_REQUERIDO') {
          this._toast.warning('⚠️ ' + (r.error.message || 'Adjuntá al menos un soporte antes de completar el paso'));
          // Mantener la ventana abierta con la sección a la vista para adjuntar evidencia
          var bd = document.querySelector('#ct-detail-backdrop');
          if (bd) {
            var st = bd.querySelector('.ct-step[data-paso="' + payload.pasoNum + '"]');
            if (st) st.classList.add('ct-step--expanded');
          }
        } else {
          this._toast.error('Error', ((r && r.error && r.error.message) || 'desconocido'));
        }
      }
    } catch (e) {
      this._toast.error('Error', e.message);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async _openCancelConfirm(id, nombre) {
    var confirmRef = this._confirmDialog();
    var confirmed;
    if (confirmRef) {
      confirmed = await confirmRef.confirm({
        title: 'Cancelar Contratación',
        message: '¿Cancelar la contratación de "' + nombre + '"? El registro se preserva como cancelado para histórico.',
        confirmText: 'Cancelar contratación',
        cancelText: 'Volver',
        type: 'danger'
      });
    } else {
      confirmed = window.confirm('¿Cancelar la contratación de "' + nombre + '"?\n\nEl registro se preserva como cancelado para histórico.');
    }
    if (!confirmed) return;
    try {
      var r = await window.electronAPI.ghDeleteContratacion({ contratacionId: id });
      if (r && r.success) {
        this._toast.success('Contratación cancelada');
        await this._loadContrataciones();
        // Verificación: la tarjeta cancelada no debe seguir visible en EN PROCESO.
        // Si la recarga devolvió datos viejos o falló en silencio, quitar el nodo
        // directamente para no dejar una tarjeta activa de algo ya cancelado.
        var stale = this.contrataciones.find(function (x) { return x.id === id && x.estado === 'en_proceso'; });
        var cardNode = this.container ? this.container.querySelector('.ct-card[data-id="' + id + '"]') : null;
        if (stale && cardNode) {
          console.warn('[Contratacion] tarjeta cancelada seguía visible, se quita del DOM:', id);
          if (cardNode.parentNode) cardNode.parentNode.removeChild(cardNode);
          var grid = this.container.querySelector('#ct-en-proceso');
          if (grid && !grid.querySelector('.ct-card')) {
            grid.innerHTML = '<div class="ct-vacio">' +
              '<span class="ct-vacio__i">' + this._icoBandeja() + '</span>' +
              '<b class="ct-vacio__t">Todavía no hay procesos en contratación</b>' +
              '<p class="ct-vacio__p">Cuando alguien quede contratado en la pestana Selección, su proceso nace aquí y avanza por los 6 pasos.</p>' +
            '</div>';
          }
        }
      } else {
        this._toast.error('Error', ((r && r.error && r.error.message) || 'desconocido'));
      }
    } catch (e) {
      this._toast.error('Error', e.message);
    }
  }

  destroy() { /* noop */ }
}

window.ContratacionComponent = ContratacionComponent;
