// modules/gestion-humana/dashboard/index.js
// 📦720 · Dashboard del módulo Gestión Humana — HTML+CSS+JS separados (v0.2.0)
//
// Estructura visual:
//   - Header (icono + título + subtítulo izq / badge + Volver der)
//   - KPIs: las CARDS v2 (helper GHKpiCards) — 3 cards por módulo
//   - Charts row 1: Personal por Cargo + Distribución por Estado
//   - Charts row 2: Nivel Educativo (donut) + Pipeline de Contratación
//   - Quick access (3 cards en el modulo de ingreso; el de personal no lo tiene)
//
// HTML: dashboard/index.html (cargado via fetch con fallback inline)
// CSS:  dashboard/index.css (link en index.html)
// Helper KPIs: shared/kpi-cards.js (window.GHKpiCards)

class DashboardComponent {
  constructor(container, companyName, moduleName, subName, onBack) {
    this.container = container;
    this.companyName = companyName;
    this.moduleName = moduleName;
    this.subName = subName;
    this.onBack = onBack;
    this.data = {
      personales: [],
      contrataciones: [],
      vacaciones: [],
      permisos: []
    };
    this.loading = true;
    // 📦750/752 · Filtros por chart. Default "all" (Todos). Se cambia con el toggle
    // interno de cada chart. Los 4 charts tienen toggle independiente:
    //   - cargo (Personal por Cargo)
    //   - estado (Distribución por Estado)
    //   - antiguedad (Antigüedad del Personal) — nuevo en 📦752
    //   - eps (Top 5 EPS) — nuevo en 📦752
    this.chartFilters = { cargo: 'all', estado: 'all', antiguedad: 'all', eps: 'all' };
  }

  // 📦1137 · El dashboard se bifurca por MÓDULO (no se duplica la vista).
  //   · 'ingreso'  → módulo "Selección y Contratación": candidatos y procesos.
  //   · 'personal' → módulo "Gestión del Personal": personal y ausencias.
  // Cualquier otro nombre (incluido el viejo "Gestión Humana") cae en
  // 'personal', que es como venía el dashboard.
  _perfil() {
    return this.moduleName === 'Selección y Contratación' ? 'ingreso' : 'personal';
  }

  // 📦1137 · Réplica del _isSameWeek de Contratación (el dashboard no depende
  // de ese componente). Mismo criterio: domingo a sábado.
  _isSameWeek(iso) {
    if (!iso) return false;
    var d = new Date(iso);
    if (isNaN(d.getTime())) return false;
    var now = new Date();
    var start = new Date(now);
    start.setHours(0, 0, 0, 0);
    start.setDate(now.getDate() - now.getDay());
    var end = new Date(start);
    end.setDate(start.getDate() + 7);
    return d >= start && d < end;
  }

  _fmt(n) {
    if (n == null) return '—';
    return new Intl.NumberFormat('es-CO').format(n);
  }
  _escHtml(s) {
    if (s == null) return '';
    return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  // 📦751 · Normaliza una fecha de cualquier formato a YYYY-MM-DD.
  // Réplica de BasePersonal._normalizeDate (la dashboard no debería depender
  // del componente, así que se duplica el helper).
  _normalizeDate(val) {
    if (!val) return null;
    if (val instanceof Date && !isNaN(val.getTime())) {
      return val.getFullYear() + '-' + String(val.getMonth() + 1).padStart(2, '0') + '-' + String(val.getDate()).padStart(2, '0');
    }
    var s = String(val).trim();
    if (!s) return null;
    if (/^\d{8}$/.test(s)) return s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6, 8);
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    var dmy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (dmy) return dmy[3] + '-' + String(dmy[2]).padStart(2, '0') + '-' + String(dmy[1]).padStart(2, '0');
    return null;
  }

  get _toast() {
    // 📦GESTION-HUMANA-TOAST — Helper estandarizado con title+subtitle+type.
    if (window.parent && window.parent.GestionHumanaToast) return window.parent.GestionHumanaToast;
    if (window.GestionHumanaToast) return window.GestionHumanaToast;
    // Fallback: KAIRToast directo (compatibilidad si el helper no cargó).
    return (window.parent && window.parent.KAIRToast) ? window.parent.KAIRToast : window.KAIRToast;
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

  async _load() {
    if (!window.electronAPI || !this.companyName) {
      this.loading = false;
      return;
    }
    try {
      var self = this;
      var api = window.electronAPI;
      var pedir = function (fn) {
        if (typeof fn !== 'function') return Promise.resolve({ success: false });
        try {
          return Promise.resolve(fn.call(api, { companyName: self.companyName }))
            .catch(function () { return { success: false }; });
        } catch (e) { return Promise.resolve({ success: false }); }
      };

      // 📦1137 · Cada módulo pide SOLO las fuentes que usa.
      // Antes se pedían las 4 siempre: el módulo de ingreso recibía
      // "vacaciones" y la descartaba, y el de personal pedía contrataciones
      // para no usarlas.
      if (this._perfil() === 'ingreso') {
        var resC = await Promise.all([
          pedir(api.ghListContrataciones)
        ]);
        this.data.contrataciones = resC[0].success ? (resC[0].data.contrataciones || []) : [];
      } else {
        var res = await Promise.all([
          pedir(api.ghListPersonal),
          pedir(api.ghListVacaciones),
          pedir(api.ghListPermisos)
        ]);
        this.data.personales = res[0].success ? (res[0].data.personales || []) : [];
        this.data.vacaciones = res[1].success ? (res[1].data.vacaciones || []) : [];
        this.data.permisos   = res[2].success ? (res[2].data.permisos || []) : [];
      }
      // 📦749 · Normalizar estados legacy (A/ACT/activo, R/RET/retirado, etc.)
      // El BasePersonalComponent lo hace, pero el dashboard no — los KPIs
      // quedaban en 0 porque buscaban 'activo' literal sin normalizar.
      var normalize = this._normalizeEstado.bind(this);
      this.data.personales.forEach(normalize);
      this.data.permisos.forEach(function (p) {
        if (p.estado) p.estado = String(p.estado).trim().toLowerCase();
      });
      this.data.vacaciones.forEach(function (p) {
        if (p.estado) p.estado = String(p.estado).trim().toLowerCase();
      });
    } catch (e) {
      console.error('[Dashboard] Error cargando datos:', e);
      this._toast.error('Error cargando dashboard', e.message);
    }
    this.loading = false;
  }

  // 📦749 · Normaliza el estado legacy del Excel a uno canónico.
  // Réplica del método de BasePersonalComponent (📦741) para no acoplar el
  // dashboard al componente. Si se vuelve a cambiar, mantener ambos sincronizados.
  // FIX bug (📦749): el legacy 'R'/'RET'/'retirado' NO depende de fechaRetiro
  // — el Excel ya indica el estado. La versión anterior con fallback contaba
  // los 625 retirados de Tempoactiva como "activos" porque fechaRetiro=null.
  _normalizeEstado(p) {
    if (!p || !p.estado) return p;
    var e = String(p.estado).trim().toLowerCase();
    if (e === 'a' || e === 'act' || e === 'activo') {
      p.estado = 'activo';
    } else if (e === 'r' || e === 'ret' || e === 'retirado') {
      p.estado = 'retirado';
    } else if (e === 'i' || e === 'ina' || e === 'inactivo') {
      p.estado = 'inactivo';
    } else if (e === 'v' || e === 'vac' || e === 'vacaciones') {
      p.estado = 'vacaciones';
    } else if (e === 'p' || e === 'per' || e === 'permiso') {
      p.estado = 'permiso';
    }
    return p;
  }

  _computeKpis() {
    var p = this.data.personales;
    var c = this.data.contrataciones;
    var v = this.data.vacaciones;
    var m = this.data.permisos;
    var self = this;
    var enProceso = c.filter(function (x) { return x.estado === 'en_proceso'; });
    var completados = c.filter(function (x) { return x.estado === 'completado'; });
    var cancelados = c.filter(function (x) { return x.estado === 'cancelado'; });
    return {
      total: p.length,
      // 📦749 · Estados ya normalizados en _load() (A/ACT → activo, R/RET → retirado)
      activos: p.filter(function (x) { return x.estado === 'activo'; }).length,
      retirados: p.filter(function (x) { return x.estado === 'retirado'; }).length,
      incapacitados: p.filter(function (x) { return x.estado === 'incapacitado'; }).length,
      maternidad: p.filter(function (x) { return x.estado === 'maternidad'; }).length,
      enVacaciones: p.filter(function (x) { return x.estado === 'vacaciones'; }).length,
      permisosActivos: m.filter(function (x) { return x.estado === 'activo'; }).length,
      contratacionesEnProceso: enProceso.length,
      // 📦1137 · Vacaciones REGISTRADAS (las solicitudes), no el estado del
      // personal: antes se pedía la lista y se descartaba.
      vacacionesRegistradas: v.length,
      // 📦1137 · Métricas de INGRESO (módulo "Selección y Contratación").
      totalProcesos: c.length - cancelados.length,
      enSeleccion: enProceso.filter(function (x) { return (x.pasoActual || 1) <= 3; }).length,
      enContratacion: enProceso.filter(function (x) { return (x.pasoActual || 1) >= 4; }).length,
      procesosCompletados: completados.length,
      procesosCancelados: cancelados.length,
      // 📦1137 · Un proceso cancelado no ingresa: queda fuera del conteo.
      ingresosEstaSemana: c.filter(function (x) { return x.estado !== 'cancelado' && self._isSameWeek(x.fechaIngreso); }).length
    };
  }

  _computeDistributions() {
    return this._computeDistributionsFor(this.data.personales);
  }

  // 📦750 · Variante que acepta un array de personales (filtrado o completo)
  // para que los toggles de los charts puedan recalcular distribuciones sin
  // tocar el state global.
  _computeDistributionsFor(personales) {
    var p = personales || [];
    var porCargo = {};
    var porNivel = {};
    var porEstado = {};
    p.forEach(function (t) {
      var cargo = t.cargo || 'Sin cargo';
      var nivel = t.nivelEducativo || 'Sin dato';
      // 📦749 · Estado ya normalizado en _load() (legacy A→activo, R→retirado)
      var estado = t.estado || 'activo';
      porCargo[cargo] = (porCargo[cargo] || 0) + 1;
      porNivel[nivel] = (porNivel[nivel] || 0) + 1;
      porEstado[estado] = (porEstado[estado] || 0) + 1;
    });
    return { porCargo: porCargo, porNivel: porNivel, porEstado: porEstado };
  }

  // === HTML ===
  async _fetchHtml() {
    try {
      var r = await fetch('modules/gestion-humana/dashboard/index.html?v=GH-20261130-seleccion');
      if (r.ok) return await r.text();
    } catch (e) {
      console.warn('[Dashboard] fetch HTML falló, usando fallback inline:', e.message);
    }
    // Fallback inline — debe coincidir con index.html
    return '<div class="db-wrapper" id="db-wrapper">' +
      '<div class="db-kpi-section"><div id="db-kpi-bar" class="db-kpi-bar"></div></div>' +
      '<div class="db-charts-row" data-row="personal">' +
        '<div class="db-chart-card"><div class="db-chart-card__head"><h3>Personal por Cargo</h3><p>Distribución por rol</p></div><div id="db-chart-cargo" class="db-chart-card__body"></div></div>' +
        '<div class="db-chart-card"><div class="db-chart-card__head"><h3>Distribución por Estado</h3><p>Estado actual</p></div><div id="db-chart-estado" class="db-chart-card__body"></div></div>' +
      '</div>' +
      '<div class="db-charts-row" data-row="personal">' +
        '<div class="db-chart-card"><div class="db-chart-card__head"><div class="db-chart-card__head-text"><h3>Antigüedad del Personal</h3><p>Años desde fecha de ingreso</p></div><div class="db-chart-toggle" data-chart-toggle="antiguedad"><button type="button" class="db-chart-toggle__btn is-active" data-filter="all">Todos</button><button type="button" class="db-chart-toggle__btn" data-filter="activo">Activos</button><button type="button" class="db-chart-toggle__btn" data-filter="retirado">Retirados</button></div></div><div id="db-chart-antiguedad" class="db-chart-card__body"></div></div>' +
        '<div class="db-chart-card"><div class="db-chart-card__head"><div class="db-chart-card__head-text"><h3>Top 5 EPS</h3><p>Entidades Promotoras de Salud más frecuentes</p></div><div class="db-chart-toggle" data-chart-toggle="eps"><button type="button" class="db-chart-toggle__btn is-active" data-filter="all">Todos</button><button type="button" class="db-chart-toggle__btn" data-filter="activo">Activos</button><button type="button" class="db-chart-toggle__btn" data-filter="retirado">Retirados</button></div></div><div id="db-chart-eps" class="db-chart-card__body"></div></div>' +
      '</div>' +
      // 📦1137 · La fila de INGRESO (la del módulo "Selección y Contratación").
      '<div class="db-charts-row" data-row="ingreso">' +
        '<div class="db-chart-card"><div class="db-chart-card__head"><div class="db-chart-card__head-text"><h3>Candidatos por Etapa</h3><p>Memo, contacto y exámenes</p></div></div><div id="db-chart-etapas" class="db-chart-card__body"></div></div>' +
        '<div class="db-chart-card"><div class="db-chart-card__head"><div class="db-chart-card__head-text"><h3>Pipeline de Contratación</h3><p>Firma, afiliaciones y activación</p></div></div><div id="db-chart-pipeline" class="db-chart-card__body"></div></div>' +
      '</div>' +
      '<div class="db-charts-row" data-row="ingreso">' +
        '<div class="db-chart-card"><div class="db-chart-card__head"><div class="db-chart-card__head-text"><h3>Procesos por Estado</h3><p>En proceso, completados y cancelados</p></div></div><div id="db-chart-estados-proceso" class="db-chart-card__body"></div></div>' +
        '<div class="db-chart-card"><div class="db-chart-card__head"><div class="db-chart-card__head-text"><h3>Ingresos por Mes</h3><p>Últimos 6 meses</p></div></div><div id="db-chart-ingresos-mes" class="db-chart-card__body"></div></div>' +
      '</div>' +
      '<div class="db-quick-access">' +
        '<h2 class="db-section-title"><i class="fas fa-bolt"></i> Acceso rápido</h2>' +
        '<div id="db-quick-access-grid" class="db-quick-access-grid"></div>' +
      '</div>' +
    '</div>';
  }

  // === RENDER ===
  async render() {
    var self = this;
    if (!this._html) this._html = await this._fetchHtml();
    this.container.innerHTML = this._html;

    // Loading state
    var kpiBar = this.container.querySelector('#db-kpi-bar');
    if (kpiBar) {
      kpiBar.innerHTML = '<div style="padding:1rem; color: var(--text-light-color); text-align:center;"><i class="fas fa-spinner fa-spin"></i> Cargando…</div>';
    }

    // Load data
    await this._load();
    this._renderKpis();
    // 📦1137 · Cada módulo muestra SU fila de charts. OJO: la fila se
    // oculta con display (no con [hidden]): .db-charts-row es un grid y
    // el atributo hidden no gana contra ese display.
    var esIngreso = this._perfil() === 'ingreso';
    this.container.querySelectorAll('.db-charts-row[data-row]').forEach(function (row) {
      var deIngreso = row.getAttribute('data-row') === 'ingreso';
      row.style.display = deIngreso === esIngreso ? '' : 'none';
    });
    if (esIngreso) {
      this._renderEtapasChart();
      this._renderPipelineChart();
      this._renderEstadosProcesoChart();
      this._renderIngresosMesChart();
    } else {
      this._renderFilteredCharts();
      this._renderAntiguedadChart();
      this._renderTopEpsChart();
    }
    this._renderQuickAccess();

    // 📦750 · Wirear los toggles de los charts (Todos/Activos/Retirados).
    // Cada toggle es independiente — afecta solo a su chart.
    this.container.querySelectorAll('.db-chart-toggle').forEach(function (toggle) {
      var chartType = toggle.getAttribute('data-chart-toggle');
      toggle.querySelectorAll('.db-chart-toggle__btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var filter = btn.getAttribute('data-filter');
          self.chartFilters[chartType] = filter;
          // Marcar visualmente el botón activo
          toggle.querySelectorAll('.db-chart-toggle__btn').forEach(function (b) { b.classList.remove('is-active'); });
          btn.classList.add('is-active');
          // Re-renderizar SOLO el chart correspondiente
          self._renderFilteredChart(chartType);
        });
      });
    });
  }

  // 📦750/752 · Re-renderiza los 4 charts que tienen toggle (cargo, estado,
  // antiguedad, eps) usando los filtros actuales. Llamado en el render inicial
  // y desde los handlers de los toggles (que solo disparan el chart afectado).
  _renderFilteredCharts() {
    this._renderFilteredChart('cargo');
    this._renderFilteredChart('estado');
    this._renderFilteredChart('antiguedad');
    this._renderFilteredChart('eps');
  }

  _renderFilteredChart(chartType) {
    var filter = this.chartFilters[chartType];
    var filteredPersonales = filter === 'all'
      ? this.data.personales
      : this.data.personales.filter(function (p) { return p.estado === filter; });
    if (chartType === 'cargo') {
      this._renderCargoChart(this._computeDistributionsFor(filteredPersonales).porCargo);
    } else if (chartType === 'estado') {
      this._renderEstadoChart(this._computeDistributionsFor(filteredPersonales).porEstado);
    } else if (chartType === 'antiguedad') {
      this._renderAntiguedadChartFor(filteredPersonales);
    } else if (chartType === 'eps') {
      this._renderTopEpsChartFor(filteredPersonales);
    }
  }

  _renderKpis() {
    var k = this._computeKpis();
    var kpiBar = this.container.querySelector('#db-kpi-bar');
    if (!kpiBar) return;
    // 📦1142 · El modulo de INGRESO pasa a las CARDS v2 (card dentro de card,
    // las mismas del Resumen): 3 cards que cuentan la historia del pipeline en
    // vez de 6 numeros en una fila. Las cards usan las clases gh-metric--v2
    // (el CSS del modulo) y el Dashboard las compacta con su propia variante
    // (gh-cards, el CSS compartido del modulo): a la mitad de alto y con
    // todo dentro cuadrado.
    // 📦1143 · sparkH: el alto del viewBox de la curva. Sin esto la curva se
    // estira con el ancho de la card (que aqui es el doble que en el Panel) y
    // la card queda altisima.
    if (this._perfil() === 'ingreso') {
      kpiBar.className = 'db-kpi-bar gh-cards';
      window.GHKpiCards.render(kpiBar, this._cardsIngreso(k), function (vista) {
        // 📦1142 · El pie usa el MISMO bus que los accesos rapidos: el home
        // valida que la vista sea del modulo (trampa 292).
        window.dispatchEvent(new CustomEvent('gh-shell-navigate', { detail: { view: vista } }));
      });
      return;
    }
    // 📦1145 · El modulo de PERSONAL tambien pasa a las CARDS v2: 3 cards que
    // cuentan la historia (cuanta gente hay, quien falta hoy y como se van las
    // vacaciones) en vez de 7 numeros en una fila. Los 7 numeros de la barra
    // vieja siguen TODOS a la vista: el total es el valor y el desglose va en
    // el chip y en la bajada.
    kpiBar.className = 'db-kpi-bar gh-cards';
    window.GHKpiCards.render(kpiBar, this._cardsPersonal(k), function (vista) {
      // 📦1145 · El pie va a una VISTA hermana del modulo: el mismo bus que
      // los accesos rapidos (trampa 292).
      window.dispatchEvent(new CustomEvent('gh-shell-navigate', { detail: { view: vista } }));
    });
  }
  // 📦1142 · Las 3 cards del modulo de INGRESO. Cada una cuenta una dimen-
  // sion del pipeline y su curva es REAL: los procesos iniciados por mes y
  // los cerrados por mes. "En proceso" es el estado de HOY (la base no guarda
  // el historico de estados), asi que su curva NO se inventa: dibuja la linea
  // de puntos (trampa 269). Los 6 numeros de la barra vieja siguen TODOS
  // a la vista: el total es el valor, y el desglose y los de mas van en el
  // chip y en la bajada.
  _cardsIngreso(k) {
    var cs = this.data.contrataciones || [];
    // La serie de los iniciados: el mes en que se creo el proceso.
    var iniciados = window.GHKpiCards.serie12Meses(cs, function (c) {
      return c.createdAt || c.fechaIngreso;
    });
    // La serie de los cerrados: el mes en que se completo (paso 6, S400).
    var cerrados = window.GHKpiCards.serie12Meses(cs.filter(function (c) {
      return c.estado === 'completado';
    }), function (c) {
      return c.s400Fecha || c.updatedAt;
    });
    // El indice 11 de la serie es el mes en curso.
    var esteMes = iniciados.length ? (iniciados[11] || 0) : 0;
    var pctCierre = k.totalProcesos > 0
      ? Math.round((k.procesosCompletados / k.totalProcesos) * 100) : 0;
    var f = this._fmt.bind(this);
    return [
      {
        clave: 'ingreso',
        sparkH: 12,
        label: 'Procesos de ingreso',
        value: k.totalProcesos,
        chipTone: k.totalProcesos > 0 ? 'ok' : 'slate',
        chipTexto: k.totalProcesos > 0 ? f(esteMes) + ' este mes' : 'Sin procesos',
        sub: k.ingresosEstaSemana > 0
          ? f(k.ingresosEstaSemana) + ' ingresan esta semana'
          : 'Nadie ingresa esta semana',
        serie: iniciados,
        pieTexto: 'Ver Contratacion',
        vista: 'contratacion'
      },
      {
        clave: 'proceso',
        sparkH: 12,
        label: 'En proceso',
        value: k.contratacionesEnProceso,
        chipTone: k.contratacionesEnProceso > 0 ? 'warn' : 'ok',
        chipTexto: k.contratacionesEnProceso > 0
          ? f(k.enSeleccion) + ' en seleccion - ' + f(k.enContratacion) + ' en contratacion'
          : 'Al dia',
        sub: k.procesosCancelados > 0
          ? f(k.procesosCancelados) + ' cancelados - estado de hoy'
          : 'Sin cancelados - estado de hoy',
        // Sin serie: el estado de hoy no tiene historico guardado.
        serie: [],
        pieTexto: 'Ver Seleccion',
        vista: 'seleccion'
      },
      {
        clave: 'completados',
        sparkH: 12,
        label: 'Completados',
        value: k.procesosCompletados,
        chipTone: pctCierre >= 50 ? 'ok' : (pctCierre > 0 ? 'warn' : 'slate'),
        chipTexto: f(pctCierre) + '% de cierre',
        sub: 'Cerrados en los ultimos 12 meses',
        serie: cerrados,
        pieTexto: 'Ver Contratacion',
        vista: 'contratacion'
      }
    ];
  }

  // 📦1145 · Las 3 cards del modulo de PERSONAL. Cada una cuenta una parte
  // de la historia del trabajador y su curva es REAL: las altas por mes (la
  // fecha de ingreso de cada uno) y las solicitudes de vacaciones por mes.
  // "Ausencias de hoy" es un estado de HOY: la base no guarda el historico de
  // los estados, asi que su curva NO se inventa, dibuja la linea de puntos
  // (trampa 269).
  _cardsPersonal(k) {
    var p = this.data.personales || [];
    var v = this.data.vacaciones || [];
    var f = this._fmt.bind(this);
    // Las altas: el mes en que entro cada trabajador.
    var altas = window.GHKpiCards.serie12Meses(p, function (t) { return t.fechaIngreso; });
    // Las solicitudes de vacaciones: el mes en que se pidieron.
    var solicitudes = window.GHKpiCards.serie12Meses(v, function (x) { return x.fechaSolicitud; });
    var aprobadas = v.filter(function (x) { return x.estado === 'aprobada'; }).length;
    // Las ausencias de HOY: el personal incapacitado, el de maternidad, el de
    // vacaciones y los permisos abiertos. OJO: son dos poblaciones distintas
    // (personas y registros de permiso), asi que el numero cuenta ausencias,
    // no personas: el que esta de vacaciones puede tener un permiso abierto
    // (lo raro, pero posible).
    var ausencias = k.incapacitados + k.maternidad + k.enVacaciones + k.permisosActivos;
    return [
      {
        clave: 'personal-total',
        sparkH: 12,
        label: 'Total personal',
        value: k.total,
        chipTone: k.activos > 0 ? 'ok' : 'slate',
        chipTexto: f(k.activos) + ' activos - ' + f(k.retirados) + ' retirados',
        sub: 'altas del personal · últimos 12 meses',
        serie: altas,
        pieTexto: 'Ver el personal',
        vista: 'personal'
      },
      {
        clave: 'personal-ausencias',
        sparkH: 12,
        label: 'Ausencias de hoy',
        value: ausencias,
        chipTone: ausencias > 0 ? 'warn' : 'ok',
        chipTexto: f(k.incapacitados) + ' incapacitados - ' + f(k.maternidad) + ' maternidad',
        sub: f(k.enVacaciones) + ' en vacaciones - ' + f(k.permisosActivos) + ' permisos activos',
        // Sin serie: el estado de HOY no tiene historico guardado.
        serie: [],
        pieTexto: 'Ver permisos',
        vista: 'permisos'
      },
      {
        clave: 'personal-vacaciones',
        sparkH: 12,
        label: 'Vacaciones registradas',
        value: k.vacacionesRegistradas,
        chipTone: k.vacacionesRegistradas > 0 ? 'ok' : 'slate',
        chipTexto: f(aprobadas) + ' aprobadas',
        sub: 'solicitudes por mes · últimos 12 meses',
        serie: solicitudes,
        pieTexto: 'Ver vacaciones',
        vista: 'vacaciones'
      }
    ];
  }

  // 📦1137 · Las barras horizontales (mismo formato que "Personal por
  // Cargo"), reutilizadas por los charts de ingreso.
  _barRowsHtml(entries, color) {
    var self = this;
    var max = Math.max.apply(null, entries.map(function (e) { return e.value; }));
    var total = entries.reduce(function (s, e) { return s + e.value; }, 0);
    return entries.map(function (e) {
      var pct = max > 0 ? (e.value / max) * 100 : 0;
      var pctTotal = total > 0 ? Math.round((e.value / total) * 100) : 0;
      return '<div class="db-bar-row">' +
        '<div class="db-bar-row__name">' + self._escHtml(e.label) + '<div class="db-bar-row__pct">' + pctTotal + '%</div></div>' +
        '<div class="db-bar-row__track"><div class="db-bar-row__fill" style="width:' + pct + '%; background:' + color + ';"></div></div>' +
        '<div class="db-bar-row__value">' + e.value + '</div>' +
      '</div>';
    }).join('');
  }

  // 📦1137 · Los procesos que hay, por etapa del pipeline.
  _procesosPorPaso() {
    var porPaso = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
    this.data.contrataciones.forEach(function (c) {
      if (!c || c.estado !== 'en_proceso') return;
      var p = c.pasoActual || 1;
      if (porPaso[p] === undefined) porPaso[p] = 0;
      porPaso[p]++;
    });
    return porPaso;
  }

  // 📦1137 · Chart 1 · Candidatos por etapa (memo, contacto, exámenes).
  _renderEtapasChart() {
    var container = this.container.querySelector('#db-chart-etapas');
    if (!container) return;
    var porPaso = this._procesosPorPaso();
    var entries = [
      { label: 'Memo por recibir', value: porPaso[1] || 0 },
      { label: 'Por contactar', value: porPaso[2] || 0 },
      { label: 'Exámenes por coordinar', value: porPaso[3] || 0 }
    ];
    if (!entries.some(function (e) { return e.value > 0; })) {
      container.innerHTML = '<p class="db-chart-empty">Sin candidatos en selección.</p>';
      return;
    }
    container.innerHTML = this._barRowsHtml(entries, '#174ea6');
  }

  // 📦1137 · Chart 2 · Pipeline de contratación (firma, afiliaciones, S400).
  _renderPipelineChart() {
    var container = this.container.querySelector('#db-chart-pipeline');
    if (!container) return;
    var porPaso = this._procesosPorPaso();
    var entries = [
      { label: 'Firma de documentos', value: porPaso[4] || 0 },
      { label: 'Afiliaciones', value: porPaso[5] || 0 },
      { label: 'Activación S400', value: porPaso[6] || 0 }
    ];
    if (!entries.some(function (e) { return e.value > 0; })) {
      container.innerHTML = '<p class="db-chart-empty">Sin procesos en contratación.</p>';
      return;
    }
    container.innerHTML = this._barRowsHtml(entries, '#0d9488');
  }

  // 📦1137 · Chart 3 · Procesos por estado (en proceso, completados, cancelados).
  _renderEstadosProcesoChart() {
    var container = this.container.querySelector('#db-chart-estados-proceso');
    if (!container) return;
    var c = this.data.contrataciones;
    var entries = [
      { label: 'En proceso', value: c.filter(function (x) { return x.estado === 'en_proceso'; }).length },
      { label: 'Completados', value: c.filter(function (x) { return x.estado === 'completado'; }).length },
      { label: 'Cancelados', value: c.filter(function (x) { return x.estado === 'cancelado'; }).length }
    ];
    if (!entries.some(function (e) { return e.value > 0; })) {
      container.innerHTML = '<p class="db-chart-empty">Sin procesos.</p>';
      return;
    }
    var self = this;
    var max = Math.max.apply(null, entries.map(function (e) { return e.value; }));
    container.innerHTML = entries.map(function (e) {
      var pct = max > 0 ? (e.value / max) * 100 : 0;
      return '<div class="db-bar-vert">' +
        '<div class="db-bar-vert__head"><span>' + self._escHtml(e.label) + '</span><strong>' + e.value + '</strong></div>' +
        '<div class="db-bar-vert__track"><div class="db-bar-vert__fill" style="width:' + pct + '%; background:#6f42c1;"></div></div>' +
      '</div>';
    }).join('');
  }

  // 📦1137 · Chart 4 · Ingresos por mes (los últimos 6 meses).
  _renderIngresosMesChart() {
    var container = this.container.querySelector('#db-chart-ingresos-mes');
    if (!container) return;
    var self = this;
    var hoy = new Date();
    var meses = [];
    for (var i = 5; i >= 0; i--) {
      var d = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
      meses.push({ y: d.getFullYear(), m: d.getMonth(), label: d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2), value: 0 });
    }
    var porClave = {};
    meses.forEach(function (x) { porClave[x.label] = x; });
    this.data.contrataciones.forEach(function (c) {
      var fi = self._normalizeDate(c.fechaIngreso);
      if (!fi) return;
      var clave = fi.slice(0, 7);
      if (porClave[clave]) porClave[clave].value++;
    });
    var ETIQUETA_MES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    var entries = meses.map(function (x) {
      return { label: ETIQUETA_MES[x.m] + ' ' + String(x.y).slice(2), value: x.value };
    });
    if (!entries.some(function (e) { return e.value > 0; })) {
      container.innerHTML = '<p class="db-chart-empty">Sin fechas de ingreso.</p>';
      return;
    }
    container.innerHTML = this._barRowsHtml(entries, '#28a745');
  }

  _renderCargoChart(data) {
    var container = this.container.querySelector('#db-chart-cargo');
    if (!container) return;
    var entries = Object.entries(data).sort(function (a, b) { return b[1] - a[1]; });
    if (entries.length === 0) { container.innerHTML = '<p class="db-chart-empty">Sin datos aún.</p>'; return; }
    var max = Math.max.apply(null, entries.map(function (e) { return e[1]; }));
    var html = '';
    entries.forEach(function (e) {
      var pct = (e[1] / max) * 100;
      html += '<div class="db-bar-row">' +
        '<div class="db-bar-row__name">' + e[0] + '</div>' +
        '<div class="db-bar-row__track"><div class="db-bar-row__fill" style="width:' + pct + '%; background:#28a745;"></div></div>' +
        '<div class="db-bar-row__value">' + e[1] + '</div>' +
      '</div>';
    });
    container.innerHTML = html;
  }

  _renderEstadoChart(data) {
    var container = this.container.querySelector('#db-chart-estado');
    if (!container) return;
    var entries = Object.entries(data).sort(function (a, b) { return b[1] - a[1]; });
    if (entries.length === 0) { container.innerHTML = '<p class="db-chart-empty">Sin datos aún.</p>'; return; }
    var max = Math.max.apply(null, entries.map(function (e) { return e[1]; }));
    var html = '';
    entries.forEach(function (e) {
      var pct = (e[1] / max) * 100;
      html += '<div class="db-bar-vert">' +
        '<div class="db-bar-vert__head"><span>' + e[0] + '</span><strong>' + e[1] + '</strong></div>' +
        '<div class="db-bar-vert__track"><div class="db-bar-vert__fill" style="width:' + pct + '%; background:#174ea6;"></div></div>' +
      '</div>';
    });
    container.innerHTML = html;
  }

  // 📦751/752 · Antigüedad del personal = años desde fecha_ingreso hasta hoy.
  // Crítico para empresas de servicios temporales con contratos 11 meses:
  // muestra qué % del personal tiene contratos largos vs cortos.
  // Acepta array filtrado (para que el toggle Todos/Activos/Retirados funcione).
  _renderAntiguedadChart() {
    this._renderAntiguedadChartFor(this.data.personales);
  }
  _renderAntiguedadChartFor(personales) {
    var container = this.container.querySelector('#db-chart-antiguedad');
    if (!container) return;
    var self = this;
    var today = new Date();
    // Buckets en orden lógico (del más reciente al más antiguo)
    var buckets = [
      { label: 'Menos de 1 año',   min: 0,    max: 1,  count: 0 },
      { label: '1 a 3 años',       min: 1,    max: 3,  count: 0 },
      { label: '3 a 5 años',       min: 3,    max: 5,  count: 0 },
      { label: '5 a 10 años',      min: 5,    max: 10, count: 0 },
      { label: 'Más de 10 años',   min: 10,   max: 999, count: 0 }
    ];
    personales.forEach(function (p) {
      if (!p.fechaIngreso) return;
      var fi = self._normalizeDate(p.fechaIngreso);
      if (!fi) return;
      var d = new Date(fi);
      if (isNaN(d.getTime())) return;
      var years = (today - d) / (1000 * 60 * 60 * 24 * 365.25);
      for (var i = 0; i < buckets.length; i++) {
        if (years >= buckets[i].min && years < buckets[i].max) {
          buckets[i].count++;
          break;
        }
      }
    });
    var total = buckets.reduce(function (s, b) { return s + b.count; }, 0);
    if (total === 0) { container.innerHTML = '<p class="db-chart-empty">Sin fechas de ingreso.</p>'; return; }
    var max = Math.max.apply(null, buckets.map(function (b) { return b.count; }));
    var html = '';
    buckets.forEach(function (b) {
      var pct = max > 0 ? (b.count / max) * 100 : 0;
      var pctTotal = Math.round((b.count / total) * 100);
      html += '<div class="db-bar-row">' +
        '<div class="db-bar-row__name">' + b.label + '<div class="db-bar-row__pct">' + pctTotal + '%</div></div>' +
        '<div class="db-bar-row__track"><div class="db-bar-row__fill" style="width:' + pct + '%; background:#6f42c1;"></div></div>' +
        '<div class="db-bar-row__value">' + b.count + '</div>' +
      '</div>';
    });
    container.innerHTML = html;
  }

  // 📦751/752 · Top 5 EPS (Entidades Promotoras de Salud) del personal.
  // Acepta array filtrado (toggle Todos/Activos/Retirados).
  _renderTopEpsChart() {
    this._renderTopEpsChartFor(this.data.personales);
  }
  _renderTopEpsChartFor(personales) {
    var container = this.container.querySelector('#db-chart-eps');
    if (!container) return;
    var self = this;
    var porEps = {};
    personales.forEach(function (p) {
      var eps = (p.eps || 'Sin dato').trim();
      if (!eps) eps = 'Sin dato';
      porEps[eps] = (porEps[eps] || 0) + 1;
    });
    var entries = Object.entries(porEps)
      .sort(function (a, b) { return b[1] - a[1] })
      .slice(0, 5);
    if (entries.length === 0) { container.innerHTML = '<p class="db-chart-empty">Sin datos de EPS.</p>'; return; }
    var total = entries.reduce(function (s, e) { return s + e[1]; }, 0);
    var max = Math.max.apply(null, entries.map(function (e) { return e[1]; }));
    var html = '';
    entries.forEach(function (e) {
      var pct = max > 0 ? (e[1] / max) * 100 : 0;
      var pctTotal = Math.round((e[1] / total) * 100);
      html += '<div class="db-bar-row">' +
        '<div class="db-bar-row__name">' + self._escHtml(e[0]) + '<div class="db-bar-row__pct">' + pctTotal + '%</div></div>' +
        '<div class="db-bar-row__track"><div class="db-bar-row__fill" style="width:' + pct + '%; background:#0d9488;"></div></div>' +
        '<div class="db-bar-row__value">' + e[1] + '</div>' +
      '</div>';
    });
    container.innerHTML = html;
  }

  _renderQuickAccess() {
    var self = this;
    var k = this._computeKpis();
    var grid = this.container.querySelector('#db-quick-access-grid');
    if (!grid) return;
    // 📦1146 · El modulo de PERSONAL ya NO tiene accesos rapidos: sus 3
    // cards de arriba llevan (por el pie) a las vistas hermanas, asi que la
    // fila de abajo repetia el camino. Se oculta la SECCION entera (con su
    // titulo), no solo las cards: si no, queda el titulo "Acceso rapido" sin
    // nada debajo. El oculto es con display (no con [hidden]): la seccion
    // no es un grid, pero el archivo ya oculta las filas de charts asi
    // (trampa 295). Al modulo de INGRESO se le dejan los suyos.
    if (this._perfil() !== 'ingreso') {
      var seccion = this.container.querySelector('.db-quick-access');
      if (seccion && seccion.style) seccion.style.display = 'none';
      return;
    }
    var items;
    // 📦1137 · Los accesos rápidos apuntan a vistas del PROPIO módulo.
    // Antes, 3 de los 4 mandaban al módulo equivocado.
    if (this._perfil() === 'ingreso') {
      items = [
        { icon: 'fa-clipboard',        iconColor: '#174ea6', iconBg: '#e8f0fe', title: 'Selección',         meta: k.enSeleccion + ' en selección',        view: 'seleccion' },
        { icon: 'fa-user-plus',        iconColor: '#0d9488', iconBg: '#ccfbf1', title: 'Contratación',      meta: k.enContratacion + ' procesos en curso',  view: 'contratacion' },
        { icon: 'fa-file-signature',   iconColor: '#6f42c1', iconBg: '#e7d6ff', title: 'Firma electrónica', meta: 'Documentos y anexos',                      view: 'firma-electronica' }
      ];
    } else {
      items = [
        { icon: 'fa-users',          iconColor: '#174ea6', iconBg: '#e8f0fe', title: 'Base de Personal',  meta: k.total + ' personas registradas',        view: 'personal' },
        { icon: 'fa-umbrella-beach', iconColor: '#ea580c', iconBg: '#ffedd5', title: 'Vacaciones',       meta: k.enVacaciones + ' en vacaciones',      view: 'vacaciones' },
        { icon: 'fa-file-medical',   iconColor: '#be123c', iconBg: '#ffe4e6', title: 'Permisos y Estados', meta: k.permisosActivos + ' activos',         view: 'permisos' },
        { icon: 'fa-bullhorn',       iconColor: '#a16207', iconBg: '#fef3c7', title: 'Comunicación',    meta: 'Anuncios y mensajes',                    view: 'comunicacion' }
      ];
    }
    grid.innerHTML = '';
    items.forEach(function (it) {
      var card = document.createElement('div');
      card.className = 'db-quick-card';
      card.innerHTML =
        '<div class="db-quick-card__icon" style="background:' + it.iconBg + ';"><i class="fas ' + it.icon + '" style="color:' + it.iconColor + ';"></i></div>' +
        '<div class="db-quick-card__body">' +
          '<div class="db-quick-card__title">' + it.title + '</div>' +
          '<div class="db-quick-card__meta">' + it.meta + '</div>' +
        '</div>' +
        '<i class="fas fa-arrow-right db-quick-card__arrow"></i>';
      card.onclick = function () {
        window.dispatchEvent(new CustomEvent('gh-shell-navigate', { detail: { view: it.view } }));
      };
      grid.appendChild(card);
    });
  }

  destroy() {
    // Sin subscripciones ni listeners globales que limpiar
  }
}

window.DashboardComponent = DashboardComponent;
