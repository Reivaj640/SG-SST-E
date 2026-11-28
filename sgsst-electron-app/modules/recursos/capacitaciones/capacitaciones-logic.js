// capacitaciones.js - Componente para la vista de administración de capacitaciones

class CapacitacionesComponent {
    constructor(container, currentCompany, moduleName, submoduleName, backToModuleCallback) {
        this.container = container;
        this.currentCompany = currentCompany;
        this.moduleName = moduleName;
        this.submoduleName = submoduleName;
        this.backToModuleCallback = backToModuleCallback;
        this.currentView = 'dashboard';
        this.currentYear = new Date().getFullYear();
        this.capacitaciones = [];
        this.filteredCapacitaciones = [];
        this.excelFilePath = null;
        this.handleFileChange = null;
        this.availableSheets = [];
        this.chartInstance = null;
        this._themeObserver = null;
    this.typeChartInstance = null;
    this.planChartInstance = null;
 this._modalInBody = null;
 this._periodModalInBody = null;
 this._confirmCallback = null;
 this._confirmModalInBody = null;
 this._isSaving = false;
 // 📄 Paginación cliente del listado (8 filas por página)
 this._currentPage = 1;
 this.PAGE_SIZE = 8;
 this._evidenciaCap = null;
 this._evidenciaFiles = [];
 this._evidenciasCache = new Map();
 this._evidenciaUploading = false;
 // Ubicaciones (NO viene del Excel, solo de la app) — persistidas en localStorage
 this._ubicaciones = this._loadUbicaciones();
 // 🆕 Horas (mismo patrón que ubicaciones) — persistidas en localStorage
 this._horas = this._loadHoras();
 // 📦 Fase 2 — Exponer el mapa de horas al global para que el adapter del
 // calendario (kair-calendar-adapter.js) pueda incluirlo como sidecar en
 // cada llamada a api.capacitaciones.getEvents. Mismo patrón que
 // `window.currentCapacitacionesComponent` (línea 81) y `window.kairDocPreview`.
 // Mantenemos un getter para que cambios en this._horas se reflejen en el
 // adapter sin re-asignar manualmente el global.
 Object.defineProperty(window, 'kairCapHoras', {
     get: () => this._horas,
     configurable: true
 });
    }

    /**
     * Carga el mapa {nombreCapacitacion: ubicacion} desde localStorage.
     * La key es estable: el nombre de la capacitación es único por hoja del Excel.
     */
    _loadUbicaciones() {
        try {
            const raw = localStorage.getItem('kair-cap-ubicaciones');
            const parsed = raw ? JSON.parse(raw) : {};
            return (parsed && typeof parsed === 'object') ? parsed : {};
        } catch (e) {
            console.warn('[CAP] Error cargando ubicaciones de localStorage:', e);
            return {};
        }
    }

    /**
     * Persiste el mapa de ubicaciones en localStorage.
     */
    _saveUbicaciones() {
        try {
            localStorage.setItem('kair-cap-ubicaciones', JSON.stringify(this._ubicaciones || {}));
        } catch (e) {
            console.warn('[CAP] Error guardando ubicaciones en localStorage:', e);
        }
    }

    /**
     * Devuelve la ubicación guardada para una capacitación (por nombre).
     */
    _getUbicacion(nombre) {
        if (!nombre) return '';
        return (this._ubicaciones && this._ubicaciones[nombre]) || '';
    }

    /**
     * Guarda la ubicación de una capacitación (por nombre).
     */
    _setUbicacion(nombre, ubicacion) {
        if (!nombre) return;
        const val = (ubicacion || '').trim();
        if (val) {
            this._ubicaciones[nombre] = val;
        } else {
            delete this._ubicaciones[nombre];
        }
        this._saveUbicaciones();
    }

    // ════════════════════════════════════════════════════════════════════
    // 🆕 HORAS (Fase 1) — Mismo patrón que ubicaciones
    // Mapa {nombreCapacitacion: 'HH:MM'} persistido en localStorage.
    // ════════════════════════════════════════════════════════════════════
    _loadHoras() {
        try {
            const raw = localStorage.getItem('kair-cap-horas');
            const parsed = raw ? JSON.parse(raw) : {};
            return (parsed && typeof parsed === 'object') ? parsed : {};
        } catch (e) {
            console.warn('[CAP] Error cargando horas de localStorage:', e);
            return {};
        }
    }

    _saveHoras() {
        try {
            localStorage.setItem('kair-cap-horas', JSON.stringify(this._horas || {}));
        } catch (e) {
            console.warn('[CAP] Error guardando horas en localStorage:', e);
        }
    }

    _getHora(nombre) {
        if (!nombre) return '';
        return (this._horas && this._horas[nombre]) || '';
    }

    _setHora(nombre, hora) {
        if (!nombre) return;
        const val = (hora || '').trim();
        if (val) {
            this._horas[nombre] = val;
        } else {
            delete this._horas[nombre];
        }
        this._saveHoras();
    }

    // ════════════════════════════════════════════════════════════════════
    // 📦 Fase 3 — CONFLICT DETECTION
    // Detecta solapamientos de horario entre capacitaciones del mismo
    // día/empresa. No compara entre empresas (scope='all' puede mostrar
    // eventos simultáneos de distintas empresas, eso NO es conflicto).
    // ════════════════════════════════════════════════════════════════════
    _horaToMinutes(hora) {
        if (!hora || !/^\d{2}:\d{2}$/.test(hora)) return null;
        const [h, m] = hora.split(':').map(Number);
        return h * 60 + m;
    }

    /**
     * Devuelve array de capacitaciones (excluyendo excludeId) que se
     * solapan con la fecha+hora+duración dadas. Las que no tienen
     * `hora` no se cuentan (backward compat con legacy data).
     */
    _detectConflicts(fecha, hora, duracionHoras, excludeId = null) {
        if (!fecha || !hora) return [];
        const startMin = this._horaToMinutes(hora);
        if (startMin === null) return [];
        const durH = parseFloat(duracionHoras) || 0;
        const endMin = startMin + Math.round(durH * 60);

        return this.capacitaciones.filter(c => {
            if (excludeId && c.id === excludeId) return false;
            if (c.fechaProgramada !== fecha) return false;
            if (!c.hora) return false;
            const cStart = this._horaToMinutes(c.hora);
            if (cStart === null) return false;
            const cEnd = cStart + Math.round((parseFloat(c.duracion) || 0) * 60);
            // Solapan si los rangos [start, end) se cruzan
            return startMin < cEnd && cStart < endMin;
        });
    }

    /**
     * Devuelve las capacitaciones que NO tienen hora persistida.
     * Es la fuente del banner "X sin hora" que se muestra al cargar.
     */
    _getCapacitacionesSinHora() {
        return this.capacitaciones.filter(c => !c.hora);
    }

    render() {
        this.container.innerHTML = '';
        window.currentCapacitacionesComponent = this;
        this.container.classList.add('capacitaciones-container');
        // 894 · el shell escribe data-theme en <html> y en los iframes, pero este
        // submódulo se monta en línea: sin este espejo sus reglas de tema y su
        // isDark de los gráficos nunca se activan.
        this._syncTheme();
        this._watchTheme();

        fetch('./modules/recursos/capacitaciones/capacitaciones-view.html?v=CAP-20261128-v5-cards')
            .then(response => response.text())
            .then(html => {
                this.container.innerHTML = html;
                // 🔒 Cache-bust en runtime del CSS del submódulo: forzar una
                // carga fresca del archivo de estilos cada vez que se abre,
                // para evitar que la app sirva el estilo viejo desde caché.
                var _cssLink = this.container.querySelector('link[href*="capacitaciones-view.css"]');
                if (_cssLink) {
                    _cssLink.href = _cssLink.href + (/\?/.test(_cssLink.href) ? '&' : '?') + 'r=' + Date.now();
                }
                setTimeout(() => {
                    this.updateHeaderContext();
                    this.initializeEventListeners();
                    this.initializeComponent();
                    this.initializeCharts();

                    this.handleFileChange = () => {
                        if (this._isSaving) return;
                        window.KAIRToast.show('Archivo modificado externamente. Recargando...', 'info');
                        this.loadDataForYear(this.currentYear);
                    };
                    window.electronAPI.onIpcMessage('capacitaciones-file-changed', this.handleFileChange);

                    this.switchView('dashboard');

                    // ✏️ NUEVO — mover modal a document.body para garantizar
                    // position:fixed real contra el viewport, independiente de
                    // cualquier transform/will-change en ancestros del renderer.
                    this._mountModalToBody();
                    // 📦1106 — Los 2 desplegables (fecha y hora) se arman al
                    // final, cuando el modal ya esta en el body.
                    this._initCapPickers();
                }, 100);
            })
            .catch(error => {
                console.error('Error al cargar la interfaz:', error);
                this.container.innerHTML = `<div class="alert alert-danger">Error crítico: ${error.message}</div>`;
            });
    }

    /**
     * 894 · Espeja en el contenedor el `data-theme` que el shell escribe en <html>.
     * Devuelve el valor vigente ('dark', 'dark-legacy', 'light' o null).
     */
    _syncTheme() {
        const theme = document.documentElement.getAttribute('data-theme');
        if (theme) {
            this.container.setAttribute('data-theme', theme);
        } else {
            this.container.removeAttribute('data-theme');
        }
        return theme || null;
    }

    /**
     * 894 · Observa el atributo en <html> para que un cambio de tema en vivo
     * repinte este submódulo sin necesidad de recargarlo.
     */
    _watchTheme() {
        if (this._themeObserver || typeof MutationObserver === 'undefined') return;
        this._themeObserver = new MutationObserver(() => {
            const antes = this.container.getAttribute('data-theme');
            this._syncTheme();
            if (this.container.getAttribute('data-theme') === antes) return;
            // Los gráficos llevan los colores horneados en el momento de crearse:
            // hay que recrearlos y volver a volcar los datos, o se quedan vacíos.
            if (!document.getElementById('planLineChart')) return;
            this.initializeCharts();
            this.updateCharts();
        });
        this._themeObserver.observe(document.documentElement, {
            attributes: true,
            attributeFilter: ['data-theme']
        });
    }

    // ✏️ NUEVO — monta el modal en document.body y copia las variables CSS del scope
    _mountModalToBody() {
        const modal = document.getElementById('trainingModal');
        if (!modal) {
            console.warn('[CapacitacionesComponent] Modal #trainingModal no encontrado.');
            return;
        }

        // Copiar variables CSS del contenedor scopeado al modal
        // para que funcionen correctamente fuera de .capacitaciones-container
        const computed = getComputedStyle(this.container);
        const cssVars = [
            '--k-primary', '--k-primary-hover', '--k-primary-light',
            '--k-success', '--k-success-light',
            '--k-warning', '--k-warning-light',
            '--k-danger',  '--k-danger-light',
            '--k-info',    '--k-info-light',
            '--k-bg-app',  '--k-bg-card', '--k-border',
            '--k-text-main', '--k-text-muted',
            '--k-radius-md', '--k-radius-lg',
            '--k-shadow-sm', '--k-shadow-md',
            '--k-font-family'
        ];

        cssVars.forEach(varName => {
            const value = computed.getPropertyValue(varName).trim();
            if (value) modal.style.setProperty(varName, value);
        });

 this._modalInBody = modal;
  document.body.appendChild(modal);

  const confirmModal = document.getElementById('confirmModal');
  if (confirmModal) {
   cssVars.forEach(varName => {
    const value = computed.getPropertyValue(varName).trim();
    if (value) confirmModal.style.setProperty(varName, value);
   });
   this._confirmModalInBody = confirmModal;
   document.body.appendChild(confirmModal);
  }

  // 🆕 Modal "Nuevo período" — mismo patrón: montar en body + variables CSS
  const periodModal = document.getElementById('periodModal');
  if (periodModal) {
   cssVars.forEach(varName => {
    const value = computed.getPropertyValue(varName).trim();
    if (value) periodModal.style.setProperty(varName, value);
   });
   this._periodModalInBody = periodModal;
   document.body.appendChild(periodModal);
  }

        console.log('[CapacitacionesComponent] Modal montado en document.body.');

        // 🆕 Wire-up del botón "Limpiar hora" (clearTrainingHora) — al hacer click,
        // vacía el input #trainingHora. Al guardar, el `_setHora(name, '')` borra la
        // key del sidecar de localStorage y la cap deja de aparecer en el calendario.
        const clearHoraBtn = document.getElementById('clearTrainingHora');
        if (clearHoraBtn) {
            clearHoraBtn.addEventListener('click', () => {
                const horaInput = document.getElementById('trainingHora');
                if (horaInput) {
                    horaInput.value = '';
                    horaInput.focus();
                    // 📦1106 — La etiqueta del desplegable tiene que seguir al
                    // campo: si no, el boton sigue mostrando la hora que se
                    // acaba de quitar.
                    if (typeof this._syncCapPickers === 'function') this._syncCapPickers();
                }
            });
        }
    }

  updateHeaderContext() {
    const companyText = document.getElementById('header-company-text');
    if (companyText) {
      companyText.textContent = this.currentCompany || '—';
    }
  }

  updateTabBadge() {
    const badge = document.getElementById('badge-trainings');
    if (!badge) return;
    const pending = this.capacitaciones.filter(c => c.status === 'pending').length;
    if (pending > 0) {
      badge.textContent = pending;
      badge.style.display = '';
    } else {
      badge.style.display = 'none';
    }
  }

    // ═════════════════════════════════════════════════════════════════
    // 📦1106 — Desplegables de FECHA y HORA del Programa de Capacitacion.
    // Mismo lenguaje visual que el Formulario de Registro de ausentismo
    // (📦1101): el <input> nativo queda OCULTO como fuente de verdad y todo
    // lo que existia (saveTraining, updateTraining, handleExportExcel) sigue
    // leyendo los mismos IDs: trainingDate y trainingHora.
    // ═════════════════════════════════════════════════════════════════

    /** Grilla del mes: 42 celdas (6 filas × 7 días), semana arrancando en
     *  lunes, con las celdas del mes vecino marcadas inMonth=false.
     *  Pura (sin this, sin DOM): por eso el test la ejecuta de verdad. */
    _buildMonthGridCap(year, month) {
        const DIAS_MES = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
        const bisiesto = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
        const diasDelMes = (month === 1 && bisiesto) ? 29 : DIAS_MES[month];
        const aIso = function (f) {
            const mm = String(f.getMonth() + 1).padStart(2, '0');
            const dd = String(f.getDate()).padStart(2, '0');
            return f.getFullYear() + '-' + mm + '-' + dd;
        };
        const offset = (new Date(year, month, 1).getDay() + 6) % 7;
        const celdas = [];
        for (let i = offset; i >= 1; i--) {
            const f = new Date(year, month, 1 - i);
            celdas.push({ iso: aIso(f), day: f.getDate(), inMonth: false });
        }
        for (let d = 1; d <= diasDelMes; d++) {
            celdas.push({ iso: aIso(new Date(year, month, d)), day: d, inMonth: true });
        }
        let siguiente = 1;
        while (celdas.length < 42) {
            celdas.push({ iso: aIso(new Date(year, month + 1, siguiente)), day: siguiente, inMonth: false });
            siguiente++;
        }
        return celdas;
    }

    /** Los horarios del dia en pasos de 15 minutos: 96 casillas (24 horas × 4).
     *  Pura (sin this, sin DOM): por eso el test la ejecuta de verdad. */
    _buildTimeSlotsCap() {
        const slots = [];
        for (let h = 0; h < 24; h++) {
            for (let m = 0; m < 60; m += 15) {
                slots.push(String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0'));
            }
        }
        return slots;
    }

    /** Convierte los 3 campos nativos en desplegables. Se llama al final del
     *  setup del formulario. */
    _initCapPickers() {
        const self = this;
        // 📦1107 — Se buscan en TODO el documento: los del modal (que viven
        // en document.body) y los de los CUATRO FILTROS de la lista.
        const cont = document;
        const dds = cont.querySelectorAll('.cap-dd');
        if (!dds.length) return;

        // Listeners globales de documento: se reemplazan en cada render para
        // no acumularlos (el modulo se vuelve a montar en cada visita)
        if (this._capDocClick) {
            document.removeEventListener('click', this._capDocClick);
            document.removeEventListener('keydown', this._capDocKey);
        }
        this._capDocClick = function (ev) {
            // Un clic DENTRO de un desplegable nunca lo cierra. Se revisa el
            // camino completo del evento (composedPath) y no solo el destino:
            // al repintar el menu (innerHTML) el boton pulsado queda
            // DESCONECTADO del documento.
            const dentro = (ev.composedPath ? ev.composedPath() : []).some(function (n) {
                return n && n.classList && n.classList.contains('cap-dd');
            }) || (ev.target && ev.target.closest && !!ev.target.closest('.cap-dd'));
            if (!dentro) self._cerrarTodosCap();
        };
        this._capDocKey = function (ev) {
            if (ev.key === 'Escape') self._cerrarTodosCap();
        };
        document.addEventListener('click', this._capDocClick);
        document.addEventListener('keydown', this._capDocKey);

        dds.forEach(dd => {
            const native = document.getElementById(dd.getAttribute('data-cap-dd'));
            const toggle = dd.querySelector('.cap-dd__toggle');
            const menu = dd.querySelector('.cap-dd__menu');
            if (!native || !toggle || !menu) return;
            const esFecha = native.type === 'date';
            const esHora = native.type === 'time';
            // 📦1106 — El TIPO es un <select>: una lista, no una rejilla.
            const esLista = native.tagName === 'SELECT';

            if (esFecha) {
                // Calendario: un solo listener delegado en el menu (sobrevive
                // a los repintados de _pintarCalendarioCap, que usa innerHTML)
                menu.addEventListener('click', function (ev) {
                    // Un clic dentro del calendario JAMAS debe cerrar el menu.
                    ev.stopPropagation();
                    const acc = ev.target.closest ? ev.target.closest('[data-cap-accion]') : null;
                    if (!acc) return;
                    const tipo = acc.getAttribute('data-cap-accion');
                    if (tipo === 'mes') {
                        const delta = parseInt(acc.getAttribute('data-cap-delta'), 10) || 0;
                        const vista = (dd.getAttribute('data-cap-view') || '').split('-');
                        const base = new Date(parseInt(vista[0], 10), parseInt(vista[1], 10) + delta, 1);
                        dd.setAttribute('data-cap-view', base.getFullYear() + '-' + base.getMonth());
                        self._pintarCalendarioCap(dd);
                    } else if (tipo === 'dia') {
                        const iso = acc.getAttribute('data-iso') || '';
                        native.value = iso;
                        // La vista queda en el mes del dia elegido: al reabrir
                        // el calendario se ve el mes donde esta la fecha.
                        const p = iso.split('-');
                        if (p.length === 3) dd.setAttribute('data-cap-view', p[0] + '-' + (parseInt(p[1], 10) - 1));
                        native.dispatchEvent(new Event('change', { bubbles: true }));
                        self._actualizarLabelCap(dd);
                        self._cerrarCap(dd);
                    } else if (tipo === 'hoy') {
                        const h = new Date();
                        native.value = h.getFullYear() + '-' +
                            String(h.getMonth() + 1).padStart(2, '0') + '-' +
                            String(h.getDate()).padStart(2, '0');
                        dd.setAttribute('data-cap-view', h.getFullYear() + '-' + h.getMonth());
                        native.dispatchEvent(new Event('change', { bubbles: true }));
                        self._actualizarLabelCap(dd);
                        self._cerrarCap(dd);
                    } else if (tipo === 'limpiar') {
                        native.value = '';
                        dd.removeAttribute('data-cap-view');
                        native.dispatchEvent(new Event('change', { bubbles: true }));
                        self._actualizarLabelCap(dd);
                        self._cerrarCap(dd);
                    }
                });
            } else if (esHora) {
                // Casillas de hora: un solo listener delegado en el menu
                menu.addEventListener('click', function (ev) {
                    ev.stopPropagation();
                    const acc = ev.target.closest ? ev.target.closest('[data-cap-accion]') : null;
                    if (!acc) return;
                    if (acc.getAttribute('data-cap-accion') !== 'hora') return;
                    const valor = acc.getAttribute('data-value') || '';
                    native.value = valor;
                    native.dispatchEvent(new Event('change', { bubbles: true }));
                    self._actualizarLabelCap(dd);
                    self._cerrarCap(dd);
                });
            } else if (esLista) {
                // 📦1106 — El TIPO: una lista de opciones. Se leen del propio
                // <select>, que queda oculto y es la fuente de verdad: asi
                // el desplegable no puede quedar desactualizado con el campo.
                menu.addEventListener('click', function (ev) {
                    ev.stopPropagation();
                    const acc = ev.target.closest ? ev.target.closest('[data-cap-accion="opcion"]') : null;
                    if (!acc) return;
                    native.value = acc.getAttribute('data-value') || '';
                    native.dispatchEvent(new Event('change', { bubbles: true }));
                    self._actualizarLabelCap(dd);
                    self._cerrarCap(dd);
                });
            }

            toggle.addEventListener('click', function () {
                if (toggle.disabled) return;
                const abierto = !menu.hidden;
                self._cerrarTodosCap();
                if (!abierto) self._abrirCap(dd);
            });

            // El rotulo del campo tambien abre el desplegable
            const rotulo = cont.querySelector('label[for="' + native.id + '"]');
            if (rotulo) {
                rotulo.addEventListener('click', function (ev) {
                    if (toggle.disabled) return;
                    ev.preventDefault();
                    // Sin esto el clic burbujea a documento y el listener de
                    // "clic fuera" cierra el menu que acaba de abrirse
                    ev.stopPropagation();
                    const abierto = !menu.hidden;
                    self._cerrarTodosCap();
                    if (!abierto) self._abrirCap(dd);
                });
            }

            self._actualizarLabelCap(dd);
        });
    }

    _abrirCap(dd) {
        const menu = dd.querySelector('.cap-dd__menu');
        const toggle = dd.querySelector('.cap-dd__toggle');
        if (!menu || !toggle || !menu.hidden) return;
        if (dd.classList.contains('cap-dd--fecha')) {
            this._pintarCalendarioCap(dd);
        } else if (dd.classList.contains('cap-dd--hora')) {
            // 📦1106 — La hora de FIN no puede ser anterior a la de INICIO:
            // esas casillas quedan deshabilitadas.
            const esTermina = dd.getAttribute('data-cap-dd') === 'termina';
            const inicio = esTermina ? document.getElementById('inicia') : null;
            this._pintarHorasCap(dd, inicio && inicio.value ? inicio.value : null);
        } else {
            // 📦1107 — El TIPO del modal y los CUATRO FILTROS de la lista son
            // listas: sus opciones se pintan desde el propio campo.
            this._pintarOpcionesCap(dd);
        }
        this._actualizarLabelCap(dd);
        menu.hidden = false;
        dd.classList.add('cap-dd--open');
        toggle.setAttribute('aria-expanded', 'true');
        // 📦1106 — Ya con medidas: la rejilla se centra en la hora actual
        if (dd.classList.contains('cap-dd--hora')) this._centrarHorasCap(dd);

        // El editor tiene scroll: si el menu no cabe hacia abajo se abre
        // hacia arriba; y si se pasa del borde derecho se ancla a la derecha
        const tRect = toggle.getBoundingClientRect();
        const mAlto = menu.offsetHeight;
        const scroller = dd.closest('.k-modal-body');
        const sRect = scroller ? scroller.getBoundingClientRect() : null;
        const limiteAbajo = Math.min(sRect ? sRect.bottom : window.innerHeight, window.innerHeight);
        const limiteArriba = Math.max(sRect ? sRect.top : 0, 0);
        const cabeAbajo = (limiteAbajo - tRect.bottom) >= (mAlto + 8);
        const cabeArriba = (tRect.top - limiteArriba) >= (mAlto + 8);
        if (!cabeAbajo && cabeArriba) menu.classList.add('cap-dd__menu--up');
        else menu.classList.remove('cap-dd__menu--up');

        menu.style.left = '';
        menu.style.right = '';
        const limiteDerecha = Math.min(sRect ? sRect.right : window.innerWidth, window.innerWidth);
        if (tRect.left + menu.offsetWidth > limiteDerecha - 8) {
            menu.style.left = 'auto';
            menu.style.right = '0';
        }
    }

    _cerrarCap(dd) {
        const menu = dd.querySelector('.cap-dd__menu');
        const toggle = dd.querySelector('.cap-dd__toggle');
        if (menu) menu.hidden = true;
        dd.classList.remove('cap-dd--open');
        if (toggle) toggle.setAttribute('aria-expanded', 'false');
    }

    _cerrarTodosCap() {
        // 📦1107 — Cierra TODOS: los del modal y los de los filtros.
        document.querySelectorAll('.cap-dd').forEach(dd => this._cerrarCap(dd));
    }

    /** Escribe en el boton lo que vale el campo oculto (o "Seleccione..."
     *  si esta vacio) y marca en el menu la opcion elegida. */
    _actualizarLabelCap(dd) {
        const native = document.getElementById(dd.getAttribute('data-cap-dd'));
        const valor = dd.querySelector('.cap-dd__value');
        if (!native || !valor) return;
        let texto = '';
        if (native.type === 'date') {
            const p = (native.value || '').split('-');
            if (p.length === 3) texto = p[2] + '/' + p[1] + '/' + p[0];
        } else if (native.tagName === 'SELECT') {
            // 📦1106 — El TIPO se muestra con el TEXTO de la opcion
            // ("Seguridad (SST)"), no con el valor interno ("sst"): el
            // valor es lo que se guarda, el texto es lo que se lee.
            const op = native.options ? native.options[native.selectedIndex] : null;
            texto = op ? op.text : (native.value || '');
        } else if (native.value) {
            // La hora se muestra en 24 h: es exactamente lo que se guarda
            texto = native.value;
        } else {
            // La hora es OPCIONAL: vacia significa "sin hora", que es lo
            // que dice la ayuda del modal ("Sin hora -> no aparece en el
            // calendario"). "Seleccione..." seria mentira.
            texto = 'Sin hora';
        }
        valor.textContent = texto || 'Seleccione...';
        dd.querySelectorAll('.cap-dd__option').forEach(op => {
            const activa = op.getAttribute('data-value') === (native.value || '');
            op.classList.toggle('cap-dd__option--active', activa);
        });
    }

    /** Re-sincroniza las etiquetas de los tres desplegables. Se llama cuando
     *  un valor cambia FUERA del desplegable (el autollenado cambia la fecha):
     *  sin esto el boton mostraria una fecha y el Excel llevaria otra. */
    _syncCapPickers() {
        // 📦1107 — Tambien los filtros: el de años se puebla por fuera.
        document.querySelectorAll('.cap-dd').forEach(dd => this._actualizarLabelCap(dd));
    }

    /** Pinta el calendario del menu de la fecha: mes en curso, navegacion
     *  con chevrons, dia de hoy marcado y el dia elegido en azul. */
    _pintarCalendarioCap(dd) {
        const native = document.getElementById(dd.getAttribute('data-cap-dd'));
        const menu = dd.querySelector('.cap-dd__menu');
        if (!native || !menu) return;
        const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
                       'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
        const hoy = new Date();
        const vista = (dd.getAttribute('data-cap-view') || '').split('-');
        let y = parseInt(vista[0], 10);
        let m = parseInt(vista[1], 10);
        if (isNaN(y) || isNaN(m)) {
            if (native.value) {
                const p = native.value.split('-');
                y = parseInt(p[0], 10);
                m = parseInt(p[1], 10) - 1;
            } else {
                y = hoy.getFullYear();
                m = hoy.getMonth();
            }
            dd.setAttribute('data-cap-view', y + '-' + m);
        }
        const isoHoy = hoy.getFullYear() + '-' +
            String(hoy.getMonth() + 1).padStart(2, '0') + '-' +
            String(hoy.getDate()).padStart(2, '0');
        const celdas = this._buildMonthGridCap(y, m);
        let dias = '';
        celdas.forEach(c => {
            const clases = ['cap-cal__day'];
            if (!c.inMonth) clases.push('cap-cal__day--out');
            if (c.iso === native.value) clases.push('cap-cal__day--sel');
            if (c.iso === isoHoy) clases.push('cap-cal__day--today');
            dias += '<button type="button" class="' + clases.join(' ') +
                '" data-cap-accion="dia" data-iso="' + c.iso + '">' + c.day + '</button>';
        });
        menu.innerHTML =
            '<div class="cap-cal__head">' +
                '<button type="button" class="cap-cal__nav" data-cap-accion="mes" data-cap-delta="-1" aria-label="Mes anterior">&#8249;</button>' +
                '<span class="cap-cal__label">' + MESES[m] + ' ' + y + '</span>' +
                '<button type="button" class="cap-cal__nav" data-cap-accion="mes" data-cap-delta="1" aria-label="Mes siguiente">&#8250;</button>' +
            '</div>' +
            '<div class="cap-cal__week"><span>L</span><span>M</span><span>X</span><span>J</span><span>V</span><span>S</span><span>D</span></div>' +
            '<div class="cap-cal__grid">' + dias + '</div>' +
            '<div class="cap-cal__foot">' +
                '<button type="button" class="cap-cal__btn" data-cap-accion="limpiar">Limpiar</button>' +
                '<button type="button" class="cap-cal__btn" data-cap-accion="hoy">Hoy</button>' +
            '</div>';
    }

    /** Pinta la rejilla de horarios del menu de una hora. La ventana
     *  valida NO esta escrita aqui:
     *  se lee del <input> nativo (min/max), que es donde ya vivia la
     *  regla de negocio. Asi, si alguien cambia la ventana, la rejilla
     *  la sigue sin que haya dos lugares que contradecirse. */
    _pintarHorasCap(dd) {
        const native = document.getElementById(dd.getAttribute('data-cap-dd'));
        const menu = dd.querySelector('.cap-dd__menu');
        if (!native || !menu) return;
        const minHora = native.min || '';
        const maxHora = native.max || '';
        let slots = this._buildTimeSlotsCap();
        if (native.value && slots.indexOf(native.value) === -1) {
            slots = [native.value].concat(slots);
        }
        let html = '<div class="cap-horas">';
        slots.forEach(s => {
            // El valor que YA tiene el campo siempre queda alcanzable: si
            // vino de una importacion fuera de la ventana, el usuario tiene
            // que poder verlo y corregirlo.
            const esElActual = s === native.value;
            const fuera = !esElActual &&
                ((minHora && s < minHora) || (maxHora && s > maxHora));
            html += '<button type="button" class="cap-dd__option"' +
                ' data-cap-accion="hora" data-value="' + s + '"' +
                (fuera ? ' disabled' : '') + '>' + s + '</button>';
        });
        html += '</div>';
        menu.innerHTML = html;
    }

    /** 📦1106 — Pinta la lista de opciones del TIPO. Las opciones se LEEN
     *  del <select> nativo (que queda oculto y es la fuente de verdad): el
     *  desplegable no escribe su propia lista, asi que no puede quedar
     *  desactualizado con el campo. Si el valor que ya tiene el campo no
     *  esta en la lista, se agrega igual: el usuario tiene que poder ver
     *  lo que hay y corregirlo. */
    _pintarOpcionesCap(dd) {
        const native = document.getElementById(dd.getAttribute('data-cap-dd'));
        const menu = dd.querySelector('.cap-dd__menu');
        if (!native || !menu || !native.options) return;
        let html = '';
        let hayActual = false;
        Array.from(native.options).forEach(op => {
            if (op.value === native.value) hayActual = true;
            html += '<button type="button" class="cap-dd__option"' +
                ' data-cap-accion="opcion" data-value="' + op.value + '">' +
                op.text + '</button>';
        });
        if (native.value && !hayActual) {
            html = '<button type="button" class="cap-dd__option"' +
                ' data-cap-accion="opcion" data-value="' + native.value + '">' +
                native.value + '</button>' + html;
        }
        menu.innerHTML = html;
    }

    /** 📦1106 — La rejilla de horarios arranca mostrando la hora que ya
     *  tiene el campo. Va DESPUES de abrir el menu: mientras esta oculto
     *  (display:none) no tiene medidas, y el scroll no aplicaba. */
    _centrarHorasCap(dd) {
        const menu = dd.querySelector('.cap-dd__menu');
        if (!menu) return;
        const grid = menu.querySelector('.cap-horas');
        // La hora es OPCIONAL: si el campo esta vacio no hay celda activa,
        // y el menu se abriria arriba del todo, sobre las casillas que
        // estan fuera de la ventana valida. En ese caso se centra en la
        // PRIMERA habilitada, que es el comienzo de la ventana.
        const activa = grid ? (grid.querySelector('.cap-dd__option--active') ||
            grid.querySelector('.cap-dd__option:not(:disabled)')) : null;
        if (!grid || !activa) return;
        grid.scrollTop = Math.max(0, (activa.offsetTop - grid.offsetTop) - (grid.clientHeight / 2) + (activa.offsetHeight / 2));
    }

    destroy() {
        if (this.excelFilePath) {
            window.electronAPI.send('stop-watching-capacitaciones');
        }
        if (this.handleFileChange) {
            window.electronAPI.removeIpcMessageListener('capacitaciones-file-changed', this.handleFileChange);
        }
        // 📦1106 — Soltar los listeners de documento de los desplegables:
        // si no, siguen vivos apuntando a un componente ya destruido.
        if (this._capDocClick) {
            document.removeEventListener('click', this._capDocClick);
            this._capDocClick = null;
        }
        if (this._capDocKey) {
            document.removeEventListener('keydown', this._capDocKey);
            this._capDocKey = null;
        }
        // 894 · soltar el observador de tema al destruir el componente
        if (this._themeObserver) {
            this._themeObserver.disconnect();
            this._themeObserver = null;
        }
  if (this.chartInstance) {
    this.chartInstance.destroy();
  }
  if (this.typeChartInstance) {
    this.typeChartInstance.destroy();
  }
  if (this.planChartInstance) {
    this.planChartInstance.destroy();
    this.planChartInstance = null;
  }
        // ✏️ NUEVO — remover modal del body al destruir el componente
        // evita que quede huérfano en el DOM si el usuario navega a otro módulo
 if (this._modalInBody && this._modalInBody.parentNode === document.body) {
  document.body.removeChild(this._modalInBody);
  this._modalInBody = null;
 }
 if (this._confirmModalInBody && this._confirmModalInBody.parentNode === document.body) {
  document.body.removeChild(this._confirmModalInBody);
  this._confirmModalInBody = null;
 }
 if (this._periodModalInBody && this._periodModalInBody.parentNode === document.body) {
  document.body.removeChild(this._periodModalInBody);
  this._periodModalInBody = null;
 }
 // Evidencias: cerrar modal y limpiar cache
 const evModal = document.getElementById('evidenciaModal');
 if (evModal && evModal.parentNode === document.body) {
   document.body.removeChild(evModal);
 }
 this._evidenciaCap = null;
 this._evidenciaFiles = [];
 this._evidenciasCache = new Map();
    }

    initializeEventListeners() {
        // Navegación (Tabs)
    document.querySelectorAll('.capacitaciones-tab').forEach(item => {
      item.addEventListener('click', () => {
        this.switchView(item.getAttribute('data-view'));
      });
    });

        // Botón Volver
        const backBtn = document.getElementById('btn-back-module');
        if (backBtn && this.backToModuleCallback) {
            backBtn.addEventListener('click', this.backToModuleCallback);
        }

        // Filtros
        const yearFilter = document.getElementById('yearFilter');
        if (yearFilter) {
            yearFilter.addEventListener('change', (e) => this.loadDataForYear(parseInt(e.target.value)));
        }
        ['typeFilter', 'statusFilter', 'monthFilter'].forEach(id => {
            document.getElementById(id)?.addEventListener('change', () => this.applyFilters());
        });
        document.getElementById('btn-clear-filters')?.addEventListener('click', () => this.clearFilters());

  // Botones de Acción del Dashboard
  document.getElementById('btn-create-period-header')?.addEventListener('click', () => this.createNewPeriod());

  // Radar → ir al listado completo
  document.getElementById('link-ver-listado')?.addEventListener('click', () => this.switchView('trainings'));

  // 📦1119 · Pies de las 3 metric cards (ver detalle)
  this._initKpiFoots();

  // Modal "Nuevo período": crear + actualizar placeholder del nombre al cambiar vigencia
  document.getElementById('btn-period-create')?.addEventListener('click', () => this._confirmCreatePeriod());
  document.getElementById('period-year')?.addEventListener('change', (e) => {
    const nameInput = document.getElementById('period-name');
    if (nameInput) nameInput.placeholder = `Plan ${e.target.value}`;
  });

  // Abrir modal en modo agregar
  const openAddModal = () => this.openModal('add');
  document.getElementById('btn-add-training')?.addEventListener('click', openAddModal);

 document.getElementById('btn-export-excel')?.addEventListener('click', () => this.exportToExcel());

 // Cerrar modales (funciona para el overlay único)
        document.querySelectorAll('.btn-close-modal').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                const modal = btn.closest('.k-modal-overlay');
                if (modal) modal.classList.remove('open');
            });
        });

        // Guardar (crea o actualiza según el estado del modal)
        document.getElementById('btn-save-training')?.addEventListener('click', () => this.saveTraining());

 this.setupEvidenciaModal();

 this.setupConfirmModal();
    }

    switchView(viewId) {
    document.querySelectorAll('.capacitaciones-tab').forEach(el => {
      el.classList.toggle('active', el.getAttribute('data-view') === viewId);
    });
        document.querySelectorAll('.k-view-section').forEach(el => el.classList.remove('active'));

        const targetSection = document.getElementById(`view-${viewId}`);
        if (targetSection) targetSection.classList.add('active');
        this.currentView = viewId;

        if (viewId === 'trainings') {
            this.renderTable();
        } else if (viewId === 'dashboard') {
            this.renderRecentList();
            setTimeout(() => this.updateCharts(), 50);
        }
    }

    openModal(type, id = null) {
        const modal        = document.getElementById('trainingModal');
        const modalTitle   = document.getElementById('modal-title');
        const modalIcon    = document.getElementById('modal-icon');
        const saveBtn      = document.getElementById('btn-save-training');
        const hiddenId     = document.getElementById('training-id');
        const form         = document.getElementById('trainingForm');

        if (!modal) return;

        if (type === 'add') {
            modalTitle.childNodes[modalTitle.childNodes.length - 1].textContent = ' Nueva Capacitación';
            modalIcon.className = 'bi bi-plus-circle';
            saveBtn.innerHTML   = '<i class="bi bi-check-lg"></i> Guardar';

            form.reset();
            hiddenId.value = '';

            const dateInput = document.getElementById('trainingDate');
            if (dateInput) dateInput.valueAsDate = new Date();

        } else if (type === 'edit') {
            const cap = this.capacitaciones.find(c => c.id === id);
            if (!cap) return;

            modalTitle.childNodes[modalTitle.childNodes.length - 1].textContent = ' Editar Capacitación';
            modalIcon.className = 'bi bi-pencil-square';
            saveBtn.innerHTML   = '<i class="bi bi-check-lg"></i> Actualizar';

            hiddenId.value = id;

            document.getElementById('trainingName').value         = cap.nombre;
            document.getElementById('trainingType').value         = cap.tipo;
            document.getElementById('trainingDate').value         = cap.fechaProgramada;
            document.getElementById('trainingDuration').value     = parseFloat(cap.duracion) || 2;
            document.getElementById('trainingInstructor').value   = cap.instructor;
            document.getElementById('trainingUbicacion').value   = cap.ubicacion || '';
            document.getElementById('trainingHora').value        = cap.hora      || '';
            document.getElementById('trainingParticipants').value = cap.participantes || 0;
        }

        // 📦1106 — Las etiquetas de los desplegables se sincronizan con los
        // valores que se acaban de cargar: sin esto el boton mostraria
        // "Seleccione..." o "Sin hora" con una fecha y una hora ya puestas.
        if (typeof this._syncCapPickers === 'function') this._syncCapPickers();

        modal.classList.add('open');
    }

 closeModals() {
  document.querySelectorAll('.k-modal-overlay').forEach(el => el.classList.remove('open'));
 }

 setupConfirmModal() {
  const btnAccept = document.getElementById('btn-confirm-accept');
  const btnCancel = document.getElementById('btn-confirm-cancel');
  const confirmModal = document.getElementById('confirmModal');

  if (btnAccept) btnAccept.addEventListener('click', () => this.acceptConfirm());
  if (btnCancel) btnCancel.addEventListener('click', () => this.hideConfirmModal());
  if (confirmModal) {
   confirmModal.addEventListener('click', (e) => {
    if (e.target === confirmModal) this.hideConfirmModal();
   });
  }
  document.addEventListener('keydown', (e) => {
   if (e.key === 'Escape' && confirmModal?.classList.contains('open')) {
    this.hideConfirmModal();
   }
  });
 }

 showConfirmModal({ title, message, warning, acceptLabel, acceptIcon, onAccept }) {
  const modal = document.getElementById('confirmModal');
  if (!modal) return Promise.resolve(false);

  const titleEl = document.getElementById('confirm-title');
  const iconEl = document.getElementById('confirm-icon');
  const msgEl = document.getElementById('confirm-message');
  const warnEl = document.getElementById('confirm-warning');
  const labelEl = document.getElementById('confirm-accept-label');
  const acceptBtn = document.getElementById('btn-confirm-accept');
  const cancelBtn = document.getElementById('btn-confirm-cancel');

  if (title) titleEl.childNodes[titleEl.childNodes.length - 1].textContent = ` ${title}`;
  if (acceptIcon) iconEl.className = `bi ${acceptIcon}`;
  if (message) msgEl.textContent = message;
  if (warning) {
   warnEl.textContent = warning;
   warnEl.style.display = '';
  } else {
   warnEl.style.display = 'none';
  }
  if (acceptLabel) labelEl.textContent = acceptLabel;
  if (acceptIcon && acceptBtn) {
   const iconInBtn = acceptBtn.querySelector('i');
   if (iconInBtn) iconInBtn.className = `bi ${acceptIcon}`;
  }

  // 📦 Fase 3 — Devuelve Promise<boolean> (true=acepta, false=cancela)
  return new Promise((resolve) => {
      this._confirmCallback = () => {
          if (onAccept) onAccept();
          resolve(true);
      };
      this._confirmCancelCallback = () => resolve(false);
      modal.classList.add('open');
      if (cancelBtn) cancelBtn.focus();
  });
 }

 hideConfirmModal() {
  const modal = document.getElementById('confirmModal');
  if (modal) modal.classList.remove('open');
  // 📦 Fase 3 — Resolver la promise pendiente con false
  if (this._confirmCancelCallback) {
      this._confirmCancelCallback();
  }
  this._confirmCallback = null;
  this._confirmCancelCallback = null;
 }

 acceptConfirm() {
  const cb = this._confirmCallback;
  this.hideConfirmModal();
  if (cb) cb();
 }

    // --- LÓGICA DE DATOS ---

    async initializeComponent() {
        try {
            const submodulePathResult = await window.electronAPI.findSubmodulePath(
                this.currentCompany, this.moduleName, this.submoduleName
            );
            if (!submodulePathResult.success) throw new Error(submodulePathResult.error);
            const submodulePath = submodulePathResult.path;

            const filesResult = await window.electronAPI.readDirectory(submodulePath);
            if (!filesResult.success) throw new Error(filesResult.error);

            const allFiles = filesResult.files || [];

            const cronogramaFiles = allFiles.filter(item => {
                const name = (item.name || item.path || '').toLowerCase();
                return name.includes('cronograma') &&
                       (name.endsWith('.xlsx') || name.endsWith('.xls')) &&
                       !name.startsWith('~$');
            });

            console.log(`📋 [CapacitacionesLogic] Archivos con "cronograma": ${cronogramaFiles.length}`);

            const allExcelFiles = cronogramaFiles.length > 0
                ? cronogramaFiles.map(item => item.name || item.path)
                : allFiles.filter(item => {
                    const fileName = (item.name || item.path || '').toLowerCase();
                    return fileName.includes('act-fo-005') &&
                           (fileName.endsWith('.xlsx') || fileName.endsWith('.xls')) &&
                           !fileName.startsWith('~$');
                }).map(item => item.name || item.path);

            allExcelFiles.sort((a, b) => {
                const aX = a.toLowerCase().endsWith('.xlsx');
                const bX = b.toLowerCase().endsWith('.xlsx');
                if (aX && !bX) return -1;
                if (!aX && bX) return 1;
                return a.localeCompare(b);
            });

            if (allExcelFiles.length === 0) {
                window.KAIRToast.show('No se encontró archivo de capacitaciones.', 'info');
                return;
            }

            this.excelFilePath = `${submodulePath}/${allExcelFiles[0]}`;
            console.log(`✅ [CapacitacionesLogic] Archivo seleccionado: ${allExcelFiles[0]}`);

            window.electronAPI.send('start-watching-capacitaciones', this.excelFilePath);
            await this._populateYearFilterFromSheets();

        } catch (error) {
            console.error('Error init:', error);
            window.KAIRToast.show(`Error: ${error.message}`, 'danger');
        }
    }

    async _populateYearFilterFromSheets() {
        const yearFilter = document.getElementById('yearFilter');
        if (!yearFilter) return;

        const sheetsResult = await window.electronAPI.getCapacitacionesSheets(this.excelFilePath);
        if (!sheetsResult.success) {
            window.KAIRToast.show('Error al leer hojas del Excel.', 'warning');
            return;
        }

        this.availableSheets = sheetsResult.sheets.filter(s => s && typeof s === 'string');

        const years = [...new Set(
            this.availableSheets
                .map(s => { const m = s.match(/\d{4}/); return m ? parseInt(m[0]) : null; })
                .filter(y => y !== null && !isNaN(y))
        )].sort((a, b) => b - a);

        yearFilter.innerHTML = '';

        if (years.length === 0) {
            yearFilter.innerHTML = '<option value="">Sin años</option>';
            // 📦1107 — El botón del filtro tiene que mostrar lo mismo.
            if (typeof this._syncCapPickers === 'function') this._syncCapPickers();
            this.capacitaciones = [];
            this.applyFilters();
            return;
        }

        years.forEach(year => {
            const option = document.createElement('option');
            option.value = year;
            option.textContent = year;
            yearFilter.appendChild(option);
        });

        const currentYear = new Date().getFullYear();
        this.currentYear  = years.includes(currentYear) ? currentYear : years[0];
        yearFilter.value  = this.currentYear;
        // 📦1107 — El filtro de años cambio de valor por fuera del
        // desplegable: el boton tiene que seguirlo.
        if (typeof this._syncCapPickers === 'function') this._syncCapPickers();

        if (this.currentYear) await this.loadDataForYear(this.currentYear);
    }

    async loadDataForYear(year) {
        this.currentYear = year;

        let sheetName = this.availableSheets.find(s =>
            s.trim().toLowerCase().includes('matriz cap.') && s.includes(year.toString())
        ) || this.availableSheets.find(s => s.includes(year.toString()));

        if (!sheetName) {
            window.KAIRToast.show(`No hay hoja para el año ${year}.`, 'warning');
            this.capacitaciones = [];
            this.applyFilters();
            return;
        }

        try {
            const excelResult = await window.electronAPI.initExcel({ filePath: this.excelFilePath, sheetName });
            if (!excelResult.success) throw new Error(excelResult.error);

            const { processedData, headers } = excelResult.data;
            this.capacitaciones = this.parseExcelDataToCapacitaciones(processedData, headers);
            // Enriquecer cada capacitación con su ubicación persistida en localStorage
            // (NO viene del Excel, es metadata local de la app)
            this.capacitaciones.forEach(cap => {
                if (cap && cap.nombre) {
                    cap.ubicacion = this._getUbicacion(cap.nombre);
                    cap.hora = this._getHora(cap.nombre);
                }
            });
            this.applyFilters();

            // 📦 Fase 3 — Banner de "capacitaciones sin hora" (legacy data).
            // Solo se muestra UNA VEZ al cargar el año. Es no-bloqueante.
            const sinHora = this._getCapacitacionesSinHora();
            if (sinHora.length > 0) {
                window.KAIRToast.show(
                    `${sinHora.length} capacitación(es) sin hora asignada. Editá cada una para que se vean correctamente en el calendario.`,
                    'warning',
                    { duration: 8000 }
                );
            }

            // Cargar el cache de evidencias en background (no bloquea la UI)
            this._loadAllEvidenciaCounts().then(() => {
              if (this.currentView === 'trainings') this.renderTable();
              this.renderRecentList();  // refresca la fila "Evidencias pendientes" del radar
            }).catch(err => {
              console.warn('[EVIDENCIA] No se pudo pre-cargar cache de evidencias:', err);
            });

            window.KAIRToast.show(`Datos del ${year} cargados.`, 'success');

        } catch (error) {
            console.error('Error loadData:', error);
            window.KAIRToast.show(`Error al cargar: ${error.message}`, 'danger');
            this.capacitaciones = [];
            this.applyFilters();
        }
    }

    async auditExcelContent(year) {
        this.currentYear = year;

        let sheetName = this.availableSheets.find(s =>
            s.trim().toLowerCase().includes('matriz cap.') && s.includes(year.toString())
        ) || this.availableSheets.find(s => s.includes(year.toString()));

        if (!sheetName) {
            window.KAIRToast.show(`No hay hoja para el año ${year}.`, 'warning');
            return;
        }

        try {
            console.log('🔍 [AUDIT] Iniciando auditoría del Excel...');
            const auditResult = await window.electronAPI.auditExcelContent({
                filePath: this.excelFilePath,
                sheetName
            });

            if (!auditResult.success) throw new Error(auditResult.error);

            const { audit } = auditResult;
            console.group('📊 RESUMEN DE AUDITORÍA');
            console.log('Archivo:', audit.filePath);
            console.log('Hoja:', audit.sheetName);
            console.log('Total filas:', audit.totalRows);
            console.log('Fila de encabezados (índice):', audit.headerRowIndex);
            console.table(audit.sampleRows.slice(0, 5).map((row, idx) => ({
                'Fila': idx + 1, 'A': row[0], 'B': row[1], 'C': row[2],
                'D': row[3], 'G': row[6], 'H': row[7], 'I': row[8]
            })));
            console.groupEnd();

            window.KAIRToast.show('Auditoría completada. Revisa la consola (F12).', 'info');
            return audit;

        } catch (error) {
            console.error('❌ [AUDIT] Error en auditoría:', error);
            window.KAIRToast.show(`Error en auditoría: ${error.message}`, 'danger');
            return null;
        }
    }

    parseExcelDataToCapacitaciones(processedData, headers) {
        const capacitaciones = [];
        const dataRows = processedData.slice(5);

        let colNombre = 1, colFecha = 3, colEstado = 8, colInstructor = 6, colDuracion = 7;

        for (let i = 0; i < Math.min(5, processedData.length); i++) {
            const row = processedData[i];
            if (!Array.isArray(row)) continue;
            for (let j = 0; j < row.length; j++) {
                const cell = String(row[j] || '').toLowerCase();
                if (cell.includes('nombre') || cell.includes('capacitación')) colNombre = j;
                if (cell.includes('fecha') || cell.includes('programada') || cell.includes('date')) colFecha = j;
                if (cell.includes('estado') || cell.includes('indicador') || cell.includes('status')) colEstado = j;
                if (cell.includes('instructor') || cell.includes('facilitador') || cell.includes('trainer')) colInstructor = j;
                if (cell.includes('duración') || cell.includes('horas') || cell.includes('duration')) colDuracion = j;
            }
        }

        console.log(`📊 [CapacitacionesLogic] Columnas detectadas: Nombre=${colNombre}, Fecha=${colFecha}, Estado=${colEstado}, Instructor=${colInstructor}, Duracion=${colDuracion}`);

        for (let i = 0; i < dataRows.length; i++) {
            const row = dataRows[i];
            if (!Array.isArray(row) || row.length < Math.max(colNombre, colFecha, colEstado)) continue;

            const getCellValue = (cell) => {
                if (cell === null || cell === undefined) return '';
                if (typeof cell === 'object' && cell.value !== undefined) return cell.value;
                return String(cell);
            };

            const nombre = String(getCellValue(row[colNombre]) || '').trim();
            if (!nombre || nombre.length < 3) continue;
            if (nombre.toLowerCase().includes('nombre de la') || nombre.toLowerCase().includes('contenido de la')) continue;
            if (nombre.toLowerCase().includes('total capacitaciones')) break;

            const tipoRaw = String(getCellValue(row[colNombre + 1] || row[2]) || 'sst');
            const tipo = tipoRaw.toLowerCase().includes('pyp') ? 'pyp' : 'sst';

            let fechaProgramada = 'No especificada';
            let fechaValue = getCellValue(row[colFecha]);

            if (!fechaValue || fechaValue === '') {
                for (let offset = -2; offset <= 2; offset++) {
                    const testCol = colFecha + offset;
                    if (testCol >= 0 && testCol < row.length) {
                        const testValue = getCellValue(row[testCol]);
                        if (testValue && testValue !== '') {
                            fechaValue = testValue;
                            colFecha = testCol;
                            break;
                        }
                    }
                }
            }

      if (fechaValue) {
        if (typeof fechaValue === 'number' && fechaValue >= 1) {
          const utcDate = new Date((fechaValue - 25569) * 86400 * 1000);
          const localDate = new Date(utcDate.getUTCFullYear(), utcDate.getUTCMonth(), utcDate.getUTCDate());
          fechaProgramada = `${localDate.getFullYear()}-${String(localDate.getMonth() + 1).padStart(2, '0')}-${String(localDate.getDate()).padStart(2, '0')}`;
        } else {
          const fechaStr = String(fechaValue).trim();
          let parsedDate = null;

          const dmyMatch = fechaStr.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
          if (dmyMatch) {
            parsedDate = new Date(parseInt(dmyMatch[3]), parseInt(dmyMatch[2]) - 1, parseInt(dmyMatch[1]));
          }

          const isoMatch = fechaStr.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
          if (!parsedDate && isoMatch) {
            parsedDate = new Date(parseInt(isoMatch[1]), parseInt(isoMatch[2]) - 1, parseInt(isoMatch[3]));
          }

          if (!parsedDate) {
            parsedDate = new Date(fechaStr);
          }

          if (parsedDate && !isNaN(parsedDate.getTime()) && parsedDate.getFullYear() >= 1900) {
            fechaProgramada = `${parsedDate.getFullYear()}-${String(parsedDate.getMonth() + 1).padStart(2, '0')}-${String(parsedDate.getDate()).padStart(2, '0')}`;
          }
        }
      }

            const instructor  = String(getCellValue(row[colInstructor]) || 'No especificado');
            const duracionNum = parseFloat(String(getCellValue(row[colDuracion])));
            const duracion    = !isNaN(duracionNum) ? `${Math.floor(duracionNum)} Horas` : '0 Horas';

            const estadoRaw = getCellValue(row[colEstado]);
            const estadoStr = String(estadoRaw || '').toLowerCase().trim();
            const estado    = (
                estadoStr.includes('ejecutado') || estadoStr.includes('completado') ||
                estadoStr.includes('realizado') || estadoStr === '1' ||
                estadoStr === '3' || estadoStr === '4' ||
                estadoStr === '100' || estadoStr.includes('si') || estadoStr.includes('sí')
            ) ? 'completed' : 'pending';

            capacitaciones.push({
                id: capacitaciones.length + 1,
                rowIndex: i + 6,
                nombre, tipo, fechaProgramada, instructor, duracion, estado,
                participantes: 0
            });
        }

        console.log(`✅ [CapacitacionesLogic] ${capacitaciones.length} capacitaciones parseadas`);
        return capacitaciones;
    }

    applyFilters() {
        const typeFilter   = document.getElementById('typeFilter')?.value   || '';
        const statusFilter = document.getElementById('statusFilter')?.value || '';
        const monthFilter  = document.getElementById('monthFilter')?.value  || '';

        let filtered = this.capacitaciones;
        if (typeFilter)   filtered = filtered.filter(c => c.tipo === typeFilter);
        if (statusFilter) filtered = filtered.filter(c => c.estado === statusFilter);
        if (monthFilter)  filtered = filtered.filter(c => {
            const f = new Date(c.fechaProgramada);
            return !isNaN(f.getTime()) && (f.getMonth() + 1) == monthFilter;
        });

    this.filteredCapacitaciones = filtered;
    // 📄 La paginación se resetea al cambiar filtros (vuelve a la página 1)
    this._currentPage = 1;
    this.updateDashboardStats();
    this.updateTabBadge();
    if (this.currentView === 'trainings') this.renderTable();
        this.renderRecentList();
        this.updateCharts();
    }

    clearFilters() {
        ['typeFilter', 'statusFilter', 'monthFilter'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.value = '';
        });
        this.applyFilters();
        window.KAIRToast.show('Filtros reseteados', 'info');
    }

    // --- RENDERIZADO UI ---

  /**
   * 📦1119 · Series mensuales reales de las 3 cards del dashboard.
   * Sale de la MISMA lista que las cards y las gráficas (filteredCapacitaciones),
   * asi que el numero de la card y su curva nunca se contradicen.
   *   · completadas[mes]  → actividades ejecutadas ese mes
   *   · pendientes[mes]   → actividades pendientes de ese mes
   *   · ejecAcum          → acumulado de ejecutadas (termina en el % de la card)
   *   · asistencia[mes]   → promedio de participantes de las actividades de ese mes
   */
  _seriesMensuales() {
      const completadas = Array(12).fill(0);
      const pendientes = Array(12).fill(0);
      const sumaPart = Array(12).fill(0);
      const conPart = Array(12).fill(0);
      (this.filteredCapacitaciones || []).forEach(cap => {
          const d = new Date(cap.fechaProgramada);
          if (isNaN(d.getTime())) return;
          const m = d.getMonth();
          if (m < 0 || m > 11) return;
          if (cap.estado === 'completed') completadas[m]++;
          else pendientes[m]++;
          const p = parseInt(cap.participantes) || 0;
          if (p > 0) { sumaPart[m] += p; conPart[m]++; }
      });
      const ejecAcum = [];
      let acc = 0;
      completadas.forEach(v => { acc += v; ejecAcum.push(acc); });
      const asistencia = conPart.map((c, i) => c > 0 ? Math.round(sumaPart[i] / c) : 0);
      // Si ninguna actividad tiene participantes, la asistencia NO es "cero":
      // es ausencia de dato, y su curva va como linea de puntos.
      const asistenciaConDatos = conPart.some(c => c > 0);
      return { completadas, pendientes, ejecAcum, asistencia, asistenciaConDatos };
  }

  /**
   * 📦1119 · Curva SVG nativa (design_system §5.8). Escala UNIFORME: el
   * viewBox es fijo y el CSS pone width:100% + height:auto, asi que la
   * curva llena el ancho sin deformar el punto final (nada de
   * preserveAspectRatio="none"). Sin dato no hay curva: se dibuja una
   * linea de puntos, nunca un invento.
   */
  _curvaSVG(vals, uid) {
      const W = 200, H = 34, PADX = 8, PADY = 5;
      const baseY = H - PADY;
      const serie = (vals || []).map(v => Number(v) || 0);
      const max = serie.length ? Math.max.apply(null, serie) : 0;

      if (serie.length < 2) {
          return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="kair-spark__svg" aria-hidden="true">'
              + '<line x1="0" y1="' + baseY + '" x2="' + W + '" y2="' + baseY + '" '
              + 'stroke="var(--kair-line)" stroke-width="1.5" stroke-dasharray="3 4" />'
              + '</svg>';
      }

      const paso = (W - PADX * 2) / (serie.length - 1);
      const pts = serie.map((v, i) => ({
          x: PADX + i * paso,
          y: max > 0 ? baseY - (v / max) * (baseY - PADY) : baseY
      }));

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

      return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="kair-spark__svg" aria-hidden="true">'
          + '<defs><linearGradient id="' + uid + '" x1="0" y1="0" x2="0" y2="1">'
          + '<stop offset="0%" stop-color="currentColor" stop-opacity="0.22" />'
          + '<stop offset="100%" stop-color="currentColor" stop-opacity="0" />'
          + '</linearGradient></defs>'
          + '<path class="kair-spark__area" d="' + area + '" fill="url(#' + uid + ')" />'
          + '<path class="kair-spark__line" d="' + d + '" fill="none" stroke="currentColor" stroke-width="2" '
          + 'stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" />'
          + '<line class="kair-spark__guide" x1="' + last.x.toFixed(1) + '" y1="0" x2="' + last.x.toFixed(1) + '" y2="' + last.y.toFixed(1) + '" '
          + 'stroke="currentColor" stroke-width="1" stroke-dasharray="2 3" opacity="0.35" />'
          + '<circle class="kair-spark__halo" cx="' + last.x.toFixed(1) + '" cy="' + last.y.toFixed(1) + '" r="6" '
          + 'fill="currentColor" opacity="0.16" />'
          + '<circle class="kair-spark__dot" cx="' + last.x.toFixed(1) + '" cy="' + last.y.toFixed(1) + '" r="3.2" '
          + 'fill="currentColor" />'
          + '</svg>';
  }

  /**
   * 📦1119 · Pinta las 3 curvas de las cards. Sin dato no hay curva:
   * se dibuja la linea de puntos (la asistencia sin registros).
   */
  _pintarCurvas() {
      const s = this._seriesMensuales();
      const ejec = document.getElementById('spark-ejecucion');
      if (ejec) ejec.innerHTML = this._curvaSVG(s.ejecAcum, 'spk-cap-ejecucion');
      const pend = document.getElementById('spark-pendientes');
      if (pend) pend.innerHTML = this._curvaSVG(s.pendientes, 'spk-cap-pendientes');
      const asist = document.getElementById('spark-asistencia');
      if (asist) asist.innerHTML = s.asistenciaConDatos
        ? this._curvaSVG(s.asistencia, 'spk-cap-asistencia')
        : this._curvaSVG([], 'spk-cap-asistencia');
  }

  /**
   * 📦1119 · Pies de las 3 cards. Cada uno lleva al detalle de SU dato:
   * ejecucion → el gráfico de ejecución mensual; pendientes → "En tu radar";
   * asistencia → el listado (donde se registra la asistencia).
   * Es navegación local: NO habla con el padre por postMessage.
   */
  _initKpiFoots() {
      document.querySelectorAll('.kair-metric-foot[data-cap-foot]').forEach(btn => {
          btn.addEventListener('click', () => {
              const destino = btn.getAttribute('data-cap-foot');
              if (destino === 'asistencia') { this.switchView('trainings'); return; }
              const ancla = destino === 'ejecucion' ? '#trainingChart' : '#radar-list';
              const target = document.querySelector(ancla);
              const tarjeta = target ? target.closest('.kair-card') : null;
              if (!tarjeta) return;
              tarjeta.scrollIntoView({ behavior: 'smooth', block: 'center' });
              tarjeta.classList.add('cap-kpi-flash');
              setTimeout(() => tarjeta.classList.remove('cap-kpi-flash'), 1400);
          });
      });
  }

  /**
   * Actualiza el HERO + las 3 metric cards del dashboard premium.
   * Usa filteredCapacitaciones (consistente con las gráficas: los filtros
   * del listado también se reflejan aquí).
   */
  updateDashboardStats() {
    const total     = this.filteredCapacitaciones.length;
    const completed = this.filteredCapacitaciones.filter(c => c.estado === 'completed').length;
    const pending   = this.filteredCapacitaciones.filter(c => c.estado === 'pending').length;
    const progress  = total > 0 ? Math.round((completed / total) * 100) : 0;
    const year      = this.currentYear || new Date().getFullYear();

    // --- HERO ---
    const eyebrowEl = document.getElementById('hero-eyebrow');
    if (eyebrowEl) eyebrowEl.textContent = `ESTADO GENERAL · PLAN ${year}`;

    const titleEl = document.getElementById('hero-title');
    if (titleEl) {
      let title;
      if (total === 0) {
        title = 'No hay actividades registradas en este período.';
      } else if (progress < 50) {
        title = `El plan necesita impulso: ${pending} de ${total} actividades siguen pendientes.`;
      } else if (progress < 80) {
        title = `El plan avanza: ${pending} de ${total} actividades siguen pendientes.`;
      } else {
        title = `El plan va en buen camino: quedan ${pending} de ${total} actividades.`;
      }
      titleEl.textContent = title;
    }

    // Próxima actividad: primera pendiente con fecha válida desde hoy (fallback: la más cercana)
    const msgEl = document.getElementById('hero-msg');
    if (msgEl) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const withDate = this.filteredCapacitaciones
        .filter(c => c.estado === 'pending')
        .map(c => ({ cap: c, d: new Date(String(c.fechaProgramada).replace(/-/g, '/')) }))
        .filter(x => !isNaN(x.d.getTime()))
        .sort((a, b) => a.d - b.d);
      const next = withDate.find(x => x.d >= today) || withDate[0];
      msgEl.textContent = next
        ? `${completed} actividades ejecutadas · próxima: ${this.formatDate(next.cap.fechaProgramada)} · ${next.cap.nombre}`
        : `${completed} actividades ejecutadas · sin actividades pendientes próximas`;
    }

    const scoreEl = document.getElementById('hero-score');
    if (scoreEl) scoreEl.textContent = `${progress}%`;
    const heroBar = document.getElementById('hero-progress-bar');
    if (heroBar) heroBar.style.width = `${progress}%`;

    // --- METRIC CARDS (📦1119 · card dentro de card) ---
    // La barra de progreso se fue: su dato (el %) lo carga ahora el chip.
    const compEl = document.getElementById('metric-comp');
    if (compEl) compEl.textContent = completed;
    const totEl = document.getElementById('metric-total');
    if (totEl) totEl.textContent = total;
    const compChip = document.getElementById('metric-comp-chip');
    if (compChip) {
      compChip.textContent = progress + '% del plan';
      compChip.className = 'kair-metric-badge ' + (progress >= 80 ? '' : progress >= 50 ? 'kair-metric-badge--warning' : 'kair-metric-badge--danger');
    }

    const pendEl = document.getElementById('metric-pend');
    if (pendEl) pendEl.textContent = pending;
    const pendChip = document.getElementById('metric-pend-chip');
    if (pendChip) {
      pendChip.textContent = pending > 0 ? 'Requieren gestión' : 'Al día';
      pendChip.className = 'kair-metric-badge ' + (pending > 0 ? 'kair-metric-badge--warning' : '');
    }

    // Asistencia: si hay participantes registrados, mostrar promedio; si no, N/D
    const asistEl     = document.getElementById('metric-asist');
    const asistDescEl = document.getElementById('metric-asist-desc');
    const asistChip   = document.getElementById('metric-asist-chip');
    const withParts   = this.filteredCapacitaciones.filter(c => (parseInt(c.participantes) || 0) > 0);
    if (withParts.length > 0) {
      const avg = Math.round(withParts.reduce((a, c) => a + (parseInt(c.participantes) || 0), 0) / withParts.length);
      if (asistEl) asistEl.textContent = `~${avg}`;
      if (asistDescEl) asistDescEl.textContent = 'Promedio de participantes por actividad';
      if (asistChip) {
        asistChip.textContent = withParts.length + ' con registro';
        asistChip.className = 'kair-metric-badge';
      }
    } else {
      if (asistEl) asistEl.textContent = 'N/D';
      if (asistDescEl) asistDescEl.textContent = 'Sin datos de asistencia';
      if (asistChip) {
        asistChip.textContent = 'Sin datos';
        asistChip.className = 'kair-metric-badge kair-metric-badge--slate';
      }
    }

    // 📦1119 · Las 3 curvas de las cards (dato real, sin inventar).
    this._pintarCurvas();

    this._updatePeriodBadge();
  }

  /** Badge "Período activo · {año}" del header */
  _updatePeriodBadge() {
    const badge = document.getElementById('badge-periodo-activo');
    if (badge) badge.textContent = this.currentYear || '—';
  }

    renderTable() {
        const tbody = document.getElementById('trainings-table-body');
        if (!tbody) return;
        tbody.innerHTML = '';

        const total = this.filteredCapacitaciones.length;
        const totalPages = Math.max(1, Math.ceil(total / this.PAGE_SIZE));
        if (!this._currentPage || this._currentPage < 1) this._currentPage = 1;
        if (this._currentPage > totalPages) this._currentPage = totalPages;

        if (total === 0) {
            tbody.innerHTML = `<tr><td colspan="10" style="text-align:center;padding:2rem;color:var(--k-text-muted);">No se encontraron capacitaciones</td></tr>`;
            this._renderPagination(0, 0, 0, 1);
            return;
        }

        const start = (this._currentPage - 1) * this.PAGE_SIZE;
        const pageItems = this.filteredCapacitaciones.slice(start, start + this.PAGE_SIZE);

        pageItems.forEach(item => {
            const tr = document.createElement('tr');
            const evCount    = this._evidenciasCache.get(item.id) || 0;
            const hasEv      = evCount > 0;
            const evTooltip  = hasEv ? `${evCount} archivo${evCount === 1 ? '' : 's'} de evidencia` : 'Sin evidencia';

            // 📦 Fase 3 — Detectar conflicto de horario (mismo día + solapamiento)
            const conflicts = this._detectConflicts(
                item.fechaProgramada, item.hora,
                parseFloat(String(item.duracion || '').replace(/[^\d.]/g, '')) || 0,
                item.id  // excluir a sí mismo
            );
            const hasConflict = conflicts.length > 0;
            if (hasConflict) tr.classList.add('k-row-conflict');
            const conflictTitle = hasConflict
                ? `Conflicto con: ${conflicts.map(c => `"${c.nombre}" (${c.hora})`).join(', ')}`
                : '';

            const isSst = item.tipo === 'sst';
            const typePill = isSst
                ? '<span class="k-pill k-pill--sst"><i class="k-pill__dot"></i>SST</span>'
                : '<span class="k-pill k-pill--pyp"><i class="k-pill__dot"></i>PYP</span>';
            const statusPill = item.estado === 'completed'
                ? '<span class="k-pill k-pill--success"><i class="k-pill__dot"></i>Realizada</span>'
                : '<span class="k-pill k-pill--warning"><i class="k-pill__dot"></i>Pendiente</span>';

            tr.innerHTML = `
                <td><span class="k-cell-name"${hasConflict ? ` title="${conflictTitle}"` : ''}>${this._esc(item.nombre)}</span></td>
                <td>${typePill}</td>
			<td class="k-cell-date">${this.formatDate(item.fechaProgramada)}</td>
                <td>${this._esc(item.instructor)}</td>
                <td>${this._esc(item.ubicacion || '')}</td>
                <td>${this._esc(item.duracion)}</td>
                <td>${item.hora || '—'}</td>
                <td>${statusPill}</td>
                <td class="text-center">
                  <button class="k-evidencia-btn ${hasEv ? 'has-files' : ''}"
                          data-id="${item.id}"
                          title="${evTooltip}"
                          aria-label="${evTooltip}">
                    <i class="bi bi-paperclip"></i>
                    ${hasEv ? `<span class="k-evidencia-btn-count">${evCount}</span>` : ''}
                  </button>
                </td>
			<td class="text-right k-cell-actions"><div class="k-cell-actions__inner">
          <button class="k-action-btn edit-btn" data-id="${item.id}" title="Editar">
            <i class="bi bi-pencil"></i>
          </button>
          ${item.estado === 'pending' ? `
          <button class="k-action-btn k-action-btn--success complete-btn"
            data-id="${item.id}" title="Marcar como Realizada">
            <i class="bi bi-check-lg"></i>
          </button>` : `
          <button class="k-action-btn k-action-btn--warning revert-btn"
            data-id="${item.id}" title="Revertir a Pendiente">
            <i class="bi bi-arrow-counterclockwise"></i>
          </button>`}
          <button class="k-action-btn k-action-btn--danger delete-btn"
            data-id="${item.id}" title="Eliminar">
            <i class="bi bi-trash"></i>
          </button>
        </div>
        </td>
            `;
            tbody.appendChild(tr);
        });

    tbody.querySelectorAll('.edit-btn').forEach(btn =>
      btn.addEventListener('click', () => this.openModal('edit', parseInt(btn.dataset.id)))
    );
    tbody.querySelectorAll('.complete-btn').forEach(btn =>
      btn.addEventListener('click', () => this.completeTraining(parseInt(btn.dataset.id)))
    );
    tbody.querySelectorAll('.revert-btn').forEach(btn =>
      btn.addEventListener('click', () => this.revertTraining(parseInt(btn.dataset.id)))
    );
    tbody.querySelectorAll('.delete-btn').forEach(btn =>
      btn.addEventListener('click', () => this.deleteTraining(parseInt(btn.dataset.id)))
    );
    tbody.querySelectorAll('.k-evidencia-btn').forEach(btn =>
      btn.addEventListener('click', () => this.openEvidenciaModal(parseInt(btn.dataset.id)))
    );

        this._renderPagination(start, pageItems.length, total, totalPages);
    }

    /** Escapa texto de usuario antes de inyectarlo como HTML */
    _esc(s) {
        return String(s ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    /**
     * Footer de paginación: "Mostrando 1–8 de N actividades" + páginas numeradas.
     * Ventana de páginas alrededor de la actual con ellipsis.
     */
    _renderPagination(start, count, total, totalPages) {
        const wrap  = document.getElementById('pagination-wrap');
        const info  = document.getElementById('pagination-info');
        const pages = document.getElementById('pagination-pages');
        if (!wrap || !info || !pages) return;

        if (total === 0) {
            wrap.style.display = 'none';
            return;
        }
        wrap.style.display = '';

        info.textContent = `Mostrando ${start + 1}–${start + count} de ${total} actividades`;

        pages.innerHTML = '';

        const mkBtn = (label, page, opts = {}) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'k-page-btn' + (opts.active ? ' is-active' : '');
            btn.innerHTML = label;
            if (opts.disabled) btn.disabled = true;
            if (opts.title) btn.title = opts.title;
            if (!opts.disabled && !opts.active) {
                btn.addEventListener('click', () => {
                    this._currentPage = page;
                    this.renderTable();
                });
            }
            return btn;
        };

        pages.appendChild(mkBtn('‹', this._currentPage - 1, { disabled: this._currentPage <= 1, title: 'Página anterior' }));

        // Ventana de páginas: 1 … c-1 c c+1 … N
        const nums = new Set([1, totalPages]);
        for (let p = this._currentPage - 1; p <= this._currentPage + 1; p++) {
            if (p >= 1 && p <= totalPages) nums.add(p);
        }
        const sorted = [...nums].sort((a, b) => a - b);
        let prev = 0;
        sorted.forEach(p => {
            if (prev && p - prev > 1) {
                const ell = document.createElement('span');
                ell.className = 'k-page-ellipsis';
                ell.textContent = '…';
                pages.appendChild(ell);
            }
            pages.appendChild(mkBtn(String(p), p, { active: p === this._currentPage }));
            prev = p;
        });

        pages.appendChild(mkBtn('›', this._currentPage + 1, { disabled: this._currentPage >= totalPages, title: 'Página siguiente' }));
    }

    /**
     * Panel "En tu radar" del dashboard premium:
     * - Hasta 3 próximas pendientes (reloj, fecha + nombre, meta tipo · ubicación, pill Programada)
     * - Fila de evidencias pendientes (usa _evidenciasCache)
     * El link "Ver listado completo →" vive en el HTML (id link-ver-listado).
     */
    renderRecentList() {
        const container = document.getElementById('radar-list');
        if (!container) return;

        const upcoming = this.filteredCapacitaciones
            .filter(d => d.estado === 'pending')
            .sort((a, b) => new Date(a.fechaProgramada) - new Date(b.fechaProgramada))
            .slice(0, 3);

        container.innerHTML = '';

        if (upcoming.length === 0) {
            container.innerHTML = '<div class="cap-radar-empty">No hay capacitaciones próximas pendientes</div>';
        } else {
            upcoming.forEach(item => {
                const div = document.createElement('div');
                div.className = 'cap-radar-item';
                const meta = `${item.tipo.toUpperCase()}${item.ubicacion ? ' · ' + item.ubicacion : ''}`;
                div.innerHTML = `
                    <div class="cap-radar-item__icon"><i class="bi bi-clock"></i></div>
                    <div class="cap-radar-item__body">
                        <div class="cap-radar-item__name">${this._esc(this.formatDate(item.fechaProgramada))} · ${this._esc(item.nombre)}</div>
                        <div class="cap-radar-item__meta">${this._esc(meta)}</div>
                    </div>
                    <span class="cap-radar-pill"><i class="cap-radar-pill__dot"></i>Programada</span>
                `;
                container.appendChild(div);
            });
        }

        // Fila "Evidencias pendientes": ejecutadas sin soporte cargado
        const evRow   = document.getElementById('radar-evidencias');
        const evCount = document.getElementById('radar-evidencias-count');
        if (evRow && evCount) {
            const sinSoporte = this.filteredCapacitaciones.filter(c =>
                c.estado === 'completed' && (this._evidenciasCache.get(c.id) || 0) === 0
            ).length;
            // Solo mostrar cuando el cache ya se cargó (si no, los counts son 0 falsos)
            const cacheLoaded = this._evidenciasCache && this._evidenciasCache.size > 0;
            if (cacheLoaded && sinSoporte > 0) {
                evCount.textContent = sinSoporte;
                evRow.style.display = '';
            } else {
                evRow.style.display = 'none';
            }
        }
    }

    // --- ACCIONES DE ESCRITURA EN EXCEL ---

    /**
     * Abre el modal "Nuevo período de capacitación" (reemplaza el confirm simple).
     * El nombre del período es cosmético/informativo: la hoja del Excel se
     * nombra por año (la API duplicateCapacitacionesSheet no soporta nombre).
     */
    async createNewPeriod() {
        if (!this.excelFilePath) {
            window.KAIRToast.show('Error: No hay archivo cargado.', 'warning');
            return;
        }

        const modal     = document.getElementById('periodModal');
        const yearSel   = document.getElementById('period-year');
        const nameInput = document.getElementById('period-name');
        if (!modal || !yearSel) return;

        const maxYear = Math.max(...this.availableSheets.map(s => {
            const m = s.match(/\d{4}/);
            return m ? parseInt(m[0]) : 0;
        }));
        const nextYear = maxYear + 1;

        // Años ya existentes en el Excel (no se pueden duplicar)
        const existingYears = new Set(this.availableSheets.map(s => {
            const m = s.match(/\d{4}/);
            return m ? parseInt(m[0]) : null;
        }).filter(y => y !== null));

        // Opciones de vigencia: los próximos 4 años sin hoja existente
        yearSel.innerHTML = '';
        let firstAvailable = null;
        for (let y = nextYear; y <= nextYear + 4; y++) {
            if (existingYears.has(y)) continue;
            const opt = document.createElement('option');
            opt.value = y;
            opt.textContent = y;
            yearSel.appendChild(opt);
            if (firstAvailable === null) firstAvailable = y;
        }

        if (firstAvailable === null) {
            window.KAIRToast.show('Ya existen hojas para los próximos años.', 'info');
            return;
        }
        yearSel.value = firstAvailable;
        if (nameInput) {
            nameInput.value = '';
            nameInput.placeholder = `Plan ${firstAvailable}`;
        }

        modal.classList.add('open');
        if (nameInput) nameInput.focus();
    }

    /** Ejecuta la creación del período con la vigencia elegida en el modal */
    async _confirmCreatePeriod() {
        const yearSel   = document.getElementById('period-year');
        const nameInput = document.getElementById('period-name');
        if (!yearSel || !yearSel.value) return;

        const nextYear  = parseInt(yearSel.value);
        const periodName = (nameInput?.value || '').trim() || `Plan ${nextYear}`;

        // Hoja base: la del año anterior a la vigencia elegida, o la primera disponible
        const baseSheet = this.availableSheets.find(s => s.includes((nextYear - 1).toString()))
            || this.availableSheets[0];

        const modal = document.getElementById('periodModal');
        if (modal) modal.classList.remove('open');

        window.KAIRToast.show(`Creando "${periodName}" (${nextYear})...`, 'info');
        try {
            const result = await window.electronAPI.duplicateCapacitacionesSheet({
                filePath: this.excelFilePath,
                currentSheetName: baseSheet,
                newYear: nextYear
            });

            if (!result?.success) throw new Error(result?.error || 'Error desconocido');

            window.KAIRToast.show(`Periodo ${nextYear} creado.`, 'success');

            const sheetsResult = await window.electronAPI.getCapacitacionesSheets(this.excelFilePath);
            if (sheetsResult.success) {
                this.availableSheets = sheetsResult.sheets.filter(s => typeof s === 'string');
                await this._populateYearFilterFromSheets();
                const yearFilter = document.getElementById('yearFilter');
                if (yearFilter) {
                    yearFilter.value = nextYear;
                    yearFilter.dispatchEvent(new Event('change'));
                    // 📦1107 — El boton del filtro de años tiene que mostrarlo.
                    if (typeof this._syncCapPickers === 'function') this._syncCapPickers();
                }
            }
        } catch (error) {
            console.error('Error creating period:', error);
            window.KAIRToast.show(`Error: ${error.message}`, 'danger');
        }
    }

    async saveTraining() {
        const hiddenId = document.getElementById('training-id').value;

        // Routing: si hay ID guardado → actualizar; si no → crear
        if (hiddenId) {
            await this.updateTraining();
            return;
        }

        const name         = document.getElementById('trainingName').value.trim();
        const newDate      = document.getElementById('trainingDate').value;
        const type         = document.getElementById('trainingType').value;
        const instructor   = document.getElementById('trainingInstructor').value;
        const ubicacion    = document.getElementById('trainingUbicacion').value;
        const hora         = document.getElementById('trainingHora').value;
        const duration     = document.getElementById('trainingDuration').value;
        const participants = parseInt(document.getElementById('trainingParticipants').value) || 0;

        if (!name || !newDate) {
            window.KAIRToast.show('Nombre y Fecha son obligatorios.', 'warning');
            return;
        }
        if (!hora) {
            window.KAIRToast.show('La hora es obligatoria.', 'warning');
            return;
        }
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) {
            window.KAIRToast.show('Formato de hora inválido (HH:MM).', 'warning');
            return;
        }
        if (hora < '06:00' || hora > '20:00') {
            window.KAIRToast.show('La hora debe estar entre 06:00 y 20:00.', 'warning');
            return;
        }

        let fechaProgramada = 'No especificada';
        const parsedDate    = new Date(newDate.replace(/-/g, '/'));
        if (!isNaN(parsedDate.getTime()) && parsedDate.getFullYear() >= 1900) {
            fechaProgramada = `${parsedDate.getFullYear()}-${String(parsedDate.getMonth() + 1).padStart(2, '0')}-${String(parsedDate.getDate()).padStart(2, '0')}`;
        } else {
            window.KAIRToast.show('La fecha ingresada no es válida.', 'warning');
            return;
        }

        const newTraining = {
            id:            this.capacitaciones.length > 0 ? Math.max(...this.capacitaciones.map(c => c.id)) + 1 : 1,
            rowIndex:      this.capacitaciones.length > 0 ? Math.max(...this.capacitaciones.map(c => c.rowIndex)) + 1 : 6,
            nombre:        name,
            tipo:          type,
            fechaProgramada,
            instructor,
            ubicacion:     ubicacion,
            hora:          hora,
            duracion:      `${duration} Horas`,
            participantes: participants,
            estado:        'pending'
        };

        this._setUbicacion(name, ubicacion);
        this._setHora(name, hora);

        // 📦 Fase 3 — Detectar conflictos ANTES de persistir. Si hay solapamiento,
        // mostrar modal de confirmación. Si el user cancela, abortamos el guardado.
        const conflicts = this._detectConflicts(fechaProgramada, hora, parseFloat(duration) || 2);
        if (conflicts.length > 0) {
            const names = conflicts.map(c => `"${c.nombre}" (${c.hora})`).join(', ');
            const proceed = await this.showConfirmModal({
                title: 'Conflicto de horario',
                message: `Esta capacitación se solapa con: ${names}`,
                warning: '¿Deseás guardarla de todas formas?',
                acceptLabel: 'Guardar igual',
                acceptIcon: 'bi-exclamation-triangle',
            });
            if (!proceed) return;  // user canceló
        }

        this.capacitaciones.push(newTraining);
        this.closeModals();
        await this._saveDataToExcel();
        this.applyFilters();
        window.KAIRToast.show('Capacitación creada.', 'success');
    }

    async updateTraining() {
        const id    = parseInt(document.getElementById('training-id').value);
        if (!id) return;

        const index = this.capacitaciones.findIndex(c => c.id === id);
        if (index === -1) return;

        const name = document.getElementById('trainingName').value.trim();
        const date = document.getElementById('trainingDate').value;

        if (!name || !date) {
            window.KAIRToast.show('Nombre y Fecha son obligatorios.', 'warning');
            return;
        }

    const p = new Date(date.replace(/-/g, '/'));
    const normalizedDate = (!isNaN(p.getTime()) && p.getFullYear() >= 1900)
      ? `${p.getFullYear()}-${String(p.getMonth() + 1).padStart(2, '0')}-${String(p.getDate()).padStart(2, '0')}`
      : date;

    const oldNombre = this.capacitaciones[index].nombre;
    const newUbicacion = document.getElementById('trainingUbicacion').value;
    const newHora      = document.getElementById('trainingHora').value;
    this.capacitaciones[index] = {
      ...this.capacitaciones[index],
      nombre: name,
      tipo: document.getElementById('trainingType').value,
      fechaProgramada: normalizedDate,
      instructor: document.getElementById('trainingInstructor').value,
      ubicacion: newUbicacion,
      hora: newHora,
      duracion: `${document.getElementById('trainingDuration').value} Horas`,
      participantes: parseInt(document.getElementById('trainingParticipants').value) || 0
    };
    // Si el nombre cambió, la key de la ubicación y hora también — migrar el valor
    if (oldNombre && oldNombre !== name) {
        this._setUbicacion(oldNombre, '');   // borrar la key vieja
        this._setHora(oldNombre, '');
    }
    this._setUbicacion(name, newUbicacion);   // guardar con la key nueva
    this._setHora(name, newHora);

    // 📦 Fase 3 — Detectar conflictos al editar (excluyendo esta misma capacitación)
    const conflictsUpdate = this._detectConflicts(
        normalizedDate, newHora,
        parseFloat(document.getElementById('trainingDuration').value) || 2,
        id
    );
    if (conflictsUpdate.length > 0) {
        const namesUpdate = conflictsUpdate.map(c => `"${c.nombre}" (${c.hora})`).join(', ');
        const proceedUpdate = await this.showConfirmModal({
            title: 'Conflicto de horario',
            message: `Esta capacitación se solapa con: ${namesUpdate}`,
            warning: '¿Deseás guardar los cambios de todas formas?',
            acceptLabel: 'Guardar igual',
            acceptIcon: 'bi-exclamation-triangle',
        });
        if (!proceedUpdate) return;  // user canceló
    }

        this.closeModals();
        await this._saveDataToExcel();
        this.applyFilters();
        window.KAIRToast.show('Capacitación actualizada.', 'success');
    }

    async completeTraining(id) {
        const index = this.capacitaciones.findIndex(c => c.id === id);
        if (index === -1) return;
        this.capacitaciones[index].estado = 'completed';
        await this._saveDataToExcel();
        this.applyFilters();
        window.KAIRToast.show('¡Capacitación completada!', 'success');
    }

  async revertTraining(id) {
    const index = this.capacitaciones.findIndex(c => c.id === id);
    if (index === -1) return;
    this.capacitaciones[index].estado = 'pending';
    await this._saveDataToExcel();
    this.applyFilters();
    window.KAIRToast.show('Capacitación revertida a Pendiente.', 'warning');
  }

 async deleteTraining(id) {
  const index = this.capacitaciones.findIndex(c => c.id === id);
  if (index === -1) return;
  const cap = this.capacitaciones[index];
  this.showConfirmModal({
   title: 'Eliminar Capacitación',
   message: `¿Eliminar la capacitación "${cap.nombre}"?`,
   warning: 'Esta acción no se puede deshacer.',
   acceptLabel: 'Eliminar',
   acceptIcon: 'bi-trash',
   onAccept: async () => {
    this.capacitaciones.splice(index, 1);
    this._setUbicacion(cap.nombre, '');  // limpiar ubicación persistida
    this._setHora(cap.nombre, '');       // limpiar hora persistida
    await this._saveDataToExcel();
    this.applyFilters();
    window.KAIRToast.show('Capacitación eliminada', 'success', { subtitle: `"${cap.nombre}" eliminada del registro` });
   }
  });
  return;
 }

    async _saveDataToExcel() {
        if (!this.excelFilePath) return;
        const sheetName = this.availableSheets.find(s => s.includes(this.currentYear.toString()));
        if (!sheetName) return;

        this._isSaving = true;
        try {
            const sorted = [...this.capacitaciones].sort((a, b) => a.rowIndex - b.rowIndex);
            window.KAIRToast.show('Guardando cambios en Excel...', 'info');

            const result = await window.electronAPI.updateCapacitacionesExcel({
                filePath: this.excelFilePath,
                capacitacionesData: sorted,
                sheetName,
                clearBeforeSave: true,
                startRow: 6
            });

            if (!result.success) throw new Error(result.error);

            await this.loadDataForYear(this.currentYear);
            window.KAIRToast.show('Guardado exitoso.', 'success');

        } catch (error) {
            console.error('Save error:', error);
            window.KAIRToast.show(`Error al guardar: ${error.message}`, 'danger');
        } finally {
            this._isSaving = false;
        }
    }

    exportToExcel() {
        window.KAIRToast.show('Exportando archivo... (Simulado)', 'info');
    }

  // --- GRÁFICOS ---

  initializeCharts() {
    // 894 · prefijo y no igualdad exacta: `dark-legacy` tambien es un tema oscuro.
    const isDark = (this.container.getAttribute('data-theme') || '').startsWith('dark');
    const textColor = isDark ? '#adb5bd' : '#6c757d';
    const gridColor = isDark ? '#3a3a4a' : '#f0f0f0';

    this.initializeTypeChart(isDark, textColor);
    this.initializeBarChart(isDark, textColor, gridColor);
    this.initializePlanChart(isDark, textColor, gridColor);
  }

  /**
   * NUEVO — Line chart "Ejecución del plan": acumulado mensual.
   * Serie azul sólida = ejecutado real; serie gris dashed = planeado.
   */
  initializePlanChart(isDark, textColor, gridColor) {
    const ctx = document.getElementById('planLineChart');
    if (!ctx) { console.warn('[CHART] planLineChart canvas no encontrado.'); return; }
    if (typeof Chart === 'undefined') { console.error('[CHART] Chart.js no cargado.'); return; }

    if (this.planChartInstance) this.planChartInstance.destroy();

    this.planChartInstance = new Chart(ctx, {
      type: 'line',
      data: {
        labels: ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'],
        datasets: [
          {
            label: 'Ejecutado real',
            data: Array(12).fill(0),
            borderColor: '#2057b8',
            backgroundColor: '#2057b8',
            fill: false,
            tension: 0.4,
            borderWidth: 2.5,
            pointRadius: 3,
            pointBackgroundColor: '#2057b8',
            pointBorderColor: '#2057b8'
          },
          {
            label: 'Planeado',
            data: Array(12).fill(0),
            borderColor: isDark ? '#7d8798' : '#b6bfcc',
            borderDash: [6, 6],
            borderWidth: 2,
            fill: false,
            tension: 0.4,
            pointRadius: 2,
            pointBackgroundColor: isDark ? '#7d8798' : '#b6bfcc'
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        resizeDelay: 200,
        scales: {
          y: {
            beginAtZero: true,
            suggestedMax: 20,
            grid: { display: false },
            ticks: { color: textColor, precision: 0, stepSize: 5 }
          },
          x: { grid: { display: false }, ticks: { color: textColor } }
        },
        plugins: { legend: { display: false } }  // leyenda custom en el HTML
      }
    });
  }

  initializeBarChart(isDark, textColor, gridColor) {
    const ctx = document.getElementById('trainingChart');
    if (!ctx) { console.warn('[CHART] trainingChart canvas no encontrado.'); return; }
    if (typeof Chart === 'undefined') { console.error('[CHART] Chart.js no cargado.'); return; }

    if (this.chartInstance) this.chartInstance.destroy();

    this.chartInstance = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'],
        datasets: [
          { label: 'Completadas', data: Array(12).fill(0), backgroundColor: '#174ea6', borderRadius: 4, barPercentage: 0.55, categoryPercentage: 0.7 },
          { label: 'Pendientes', data: Array(12).fill(0), backgroundColor: '#f6d9a0', borderRadius: 4, barPercentage: 0.55, categoryPercentage: 0.7 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        resizeDelay: 200,
        scales: {
          y: { beginAtZero: true, grid: { display: false }, ticks: { color: textColor, precision: 0, stepSize: 3 } },
          x: { grid: { display: false }, ticks: { color: textColor } }
        },
        plugins: { legend: { display: false } }  // leyenda custom en el HTML
      }
    });
  }

  initializeTypeChart(isDark, textColor) {
    const ctx = document.getElementById('typeChart');
    if (!ctx) { console.warn('[CHART] typeChart canvas no encontrado.'); return; }
    if (typeof Chart === 'undefined') { console.error('[CHART] Chart.js no cargado.'); return; }

    if (this.typeChartInstance) this.typeChartInstance.destroy();

    const sstColor = '#1e4ed8';
    const pypColor = '#b7c8ea';

    // Plugin inline: número grande al centro de la dona ("{total}" + "actividades")
    const centerTextPlugin = {
      id: 'capCenterText',
      afterDraw: (chart) => {
        const { ctx: c, chartArea } = chart;
        if (!chartArea) return;
        const data = chart.data.datasets[0].data || [];
        const total = data.reduce((a, b) => a + b, 0);
        const centerX = (chartArea.left + chartArea.right) / 2;
        const centerY = (chartArea.top + chartArea.bottom) / 2;
        c.save();
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.font = "800 26px Manrope, 'DM Sans', sans-serif";
        c.fillStyle = isDark ? '#e9ecef' : '#14213d';
        c.fillText(String(total), centerX, centerY - 8);
        c.font = "500 11px 'DM Sans', sans-serif";
        c.fillStyle = isDark ? '#adb5bd' : '#748096';
        c.fillText('actividades', centerX, centerY + 12);
        c.restore();
      }
    };

    this.typeChartInstance = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: ['SST', 'PYP'],
        datasets: [{
          data: [0, 0],
          backgroundColor: [sstColor, pypColor],
          borderWidth: 0,
          hoverOffset: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '65%',
        plugins: {
          legend: { display: false },  // leyenda lateral custom en el HTML (#donut-legend)
          tooltip: {
            callbacks: {
              label: function(context) {
                const total = context.dataset.data.reduce((a, b) => a + b, 0);
                const value = context.parsed;
                const pct = total > 0 ? Math.round((value / total) * 100) : 0;
                return ` ${context.label}: ${value} (${pct}%)`;
              }
            }
          }
        }
      },
      plugins: [centerTextPlugin]
    });
  }

  updateCharts() {
    // 📦1119 · Una sola fuente de la serie mensual: la que usan las cards Y
    // las gráficas. Si el que dibuja y el que calcula dijeran cosas
    // distintas, la curva de la card y la barra del gráfico se contradirian.
    const s = this._seriesMensuales();
    const completedData = s.completadas;
    const pendingData = s.pendientes;
    const totalPerMonth = completedData.map((v, i) => v + pendingData[i]);

    if (this.chartInstance) {
      this.chartInstance.data.datasets[0].data = completedData;
      this.chartInstance.data.datasets[1].data = pendingData;
      this.chartInstance.update();
    }

    // Line chart: series acumuladas (ejecutado real vs planeado)
    if (this.planChartInstance) {
      const cum = (arr) => {
        let acc = 0;
        return arr.map(v => (acc += v));
      };
      this.planChartInstance.data.datasets[0].data = cum(completedData);
      this.planChartInstance.data.datasets[1].data = cum(totalPerMonth);
      this.planChartInstance.update();
    }

    this.updateTypeChart();
  }

  updateTypeChart() {
    if (!this.typeChartInstance) return;

    const sstCount = this.filteredCapacitaciones.filter(c => c.tipo === 'sst').length;
    const pypCount = this.filteredCapacitaciones.filter(c => c.tipo === 'pyp').length;
    const total = sstCount + pypCount;

    this.typeChartInstance.data.datasets[0].data = [sstCount, pypCount];
    this.typeChartInstance.update();

    // Leyenda DEBAJO de la dona: filas "● SST ....... 12 · 63%" con separador
    const legend = document.getElementById('donut-legend');
    if (legend) {
      const pct = (n) => total > 0 ? Math.round((n / total) * 100) : 0;
      legend.innerHTML = `
        <div class="cap-donut-legend__row">
          <span class="cap-donut-legend__name"><i class="cap-donut-legend__dot" style="background:#1e4ed8"></i>SST</span>
          <span class="cap-donut-legend__pct">${sstCount} · ${pct(sstCount)}%</span>
        </div>
        <div class="cap-donut-legend__row">
          <span class="cap-donut-legend__name"><i class="cap-donut-legend__dot" style="background:#b7c8ea"></i>PYP</span>
          <span class="cap-donut-legend__pct">${pypCount} · ${pct(pypCount)}%</span>
        </div>
      `;
    }
  }

  // --- UTILIDADES ---

  // ===== GESTIÓN DE EVIDENCIAS =====

  setupEvidenciaModal() {
    // Cerrar modal
    document.querySelectorAll('[data-close-evidencia]').forEach(btn => {
      btn.addEventListener('click', () => this.closeEvidenciaModal());
    });

    // Click fuera del overlay cierra
    const overlay = document.getElementById('evidenciaModal');
    if (overlay) {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) this.closeEvidenciaModal();
      });
    }

    // Esc cierra
    document.addEventListener('keydown', (e) => {
      const modal = document.getElementById('evidenciaModal');
      if (e.key === 'Escape' && modal && modal.classList.contains('open')) {
        this.closeEvidenciaModal();
      }
    });

    // File input change
    const fileInput = document.getElementById('evidenciaFileInput');
    if (fileInput) {
      fileInput.addEventListener('change', (e) => {
        const files = Array.from(e.target.files || []);
        if (files.length > 0 && this._evidenciaCap) {
          this._uploadEvidenciaFiles(this._evidenciaCap, files);
        }
        e.target.value = '';
      });
    }

    // Drag & drop
    const dropzone = document.getElementById('evidenciaDropzone');
    if (dropzone) {
      ['dragenter', 'dragover'].forEach(evt => {
        dropzone.addEventListener(evt, (e) => {
          e.preventDefault();
          e.stopPropagation();
          dropzone.classList.add('is-dragging');
        });
      });

      ['dragleave', 'drop'].forEach(evt => {
        dropzone.addEventListener(evt, (e) => {
          e.preventDefault();
          e.stopPropagation();
          dropzone.classList.remove('is-dragging');
        });
      });

      dropzone.addEventListener('drop', (e) => {
        const files = Array.from(e.dataTransfer?.files || []);
        if (files.length > 0 && this._evidenciaCap) {
          this._uploadEvidenciaFiles(this._evidenciaCap, files);
        }
      });
    }
  }

  /**
   * Ruta de la carpeta del submódulo (donde está el Excel y donde vivirá
   * la carpeta de evidencias como hermana). Devuelve null si todavía no
   * hay archivo de Excel cargado.
   */
  _getEvidenciaSubmodulePath() {
    if (!this.excelFilePath) return null;
    const sep = this.excelFilePath.includes('\\') ? '\\' : '/';
    const lastSep = this.excelFilePath.lastIndexOf(sep);
    if (lastSep === -1) return null;
    return this.excelFilePath.substring(0, lastSep);
  }

  /**
   * Genera un nombre de carpeta estable para una capacitación:
   * cap-<id>-<slug-del-nombre>
   */
  _getCapFolderName(cap) {
    const slug = this._slugify(cap.nombre || `cap-${cap.id}`);
    return `cap-${cap.id}-${slug}`.substring(0, 60);
  }

  /**
   * Construye la ruta completa de la carpeta de evidencia de una cap
   * SIN crearla en disco. Usar _ensureEvidenciaFolders() antes de subir.
   */
  _getEvidenciaFolder(cap) {
    const submodule = this._getEvidenciaSubmodulePath();
    if (!submodule) return null;
    const sep = submodule.includes('\\') ? '\\' : '/';
    return submodule + sep + 'evidencias-capacitaciones' + sep + this._getCapFolderName(cap);
  }

  /**
   * Crea (si no existe) la carpeta `evidencias-capacitaciones/` y dentro la
   * carpeta de la cap. Devuelve la ruta final. Es idempotente: si las
   * carpetas ya existen, el backend responde success:true sin error.
   */
  async _ensureEvidenciaFolders(cap) {
    const submodule = this._getEvidenciaSubmodulePath();
    if (!submodule) throw new Error('No hay ruta del submódulo cargada');

    const submoduleFwd = submodule.replace(/\\/g, '/');

    // Nivel 1: evidencias-capacitaciones
    const baseResult = await window.electronAPI.createProviderFolder(
      submoduleFwd, 'evidencias-capacitaciones'
    );
    if (!baseResult || !baseResult.success) {
      throw new Error(`No se pudo crear carpeta base de evidencias: ${baseResult?.error || 'unknown'}`);
    }

    const basePath = (baseResult.path || '').replace(/\\/g, '/');

    // Nivel 2: evidencias-capacitaciones/<cap-X-...>
    const capResult = await window.electronAPI.createProviderFolder(
      basePath, this._getCapFolderName(cap)
    );
    if (!capResult || !capResult.success) {
      throw new Error(`No se pudo crear carpeta de la capacitación: ${capResult?.error || 'unknown'}`);
    }

    return capResult.path;
  }

  /**
   * Normaliza un string para usar como nombre de carpeta:
   * lowercase, sin acentos, sin caracteres especiales, kebab-case, max 40 chars.
   */
  _slugify(text) {
    return (text || '')
      .toString()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, ' ')
      .trim()
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .substring(0, 40) || 'cap';
  }

  _evidenciaIconClass(fileName) {
    const ext = (fileName.split('.').pop() || '').toLowerCase();
    if (ext === 'pdf') return 'is-pdf bi-file-earmark-pdf-fill';
    if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'].includes(ext)) return 'is-image bi-file-earmark-image';
    if (['doc', 'docx'].includes(ext)) return 'is-doc bi-file-earmark-word-fill';
    return 'bi-file-earmark';
  }

  _formatBytes(bytes) {
    if (!bytes || bytes <= 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    let v = bytes;
    let i = 0;
    while (v >= 1024 && i < units.length - 1) {
      v /= 1024;
      i++;
    }
    return v.toFixed(v < 10 && i > 0 ? 1 : 0) + ' ' + units[i];
  }

  /**
   * Cuenta archivos para TODAS las capacitaciones del año actual.
   * Cachea los resultados en this._evidenciasCache (id → count).
   * Si una carpeta no existe, cuenta 0.
   */
  async _loadAllEvidenciaCounts() {
    this._evidenciasCache = new Map();

    if (!this.excelFilePath) return;

    const submodule = this._getEvidenciaSubmodulePath();
    if (!submodule) return;

    const base = submodule + (submodule.includes('\\') ? '\\' : '/') + 'evidencias-capacitaciones';
    const sep = base.includes('\\') ? '\\' : '/';

    for (const cap of this.capacitaciones) {
      const folderName = this._getCapFolderName(cap);
      const folderPath = base + sep + folderName;

      try {
        const result = await window.electronAPI.listProviderFiles(folderPath);
        if (result && result.success && Array.isArray(result.files)) {
          this._evidenciasCache.set(cap.id, result.files.length);
        } else {
          this._evidenciasCache.set(cap.id, 0);
        }
      } catch (e) {
        this._evidenciasCache.set(cap.id, 0);
      }
    }
  }

  async openEvidenciaModal(capId) {
    const cap = this.capacitaciones.find(c => c.id === capId);
    if (!cap) {
      window.KAIRToast.show('Capacitación no encontrada', 'warning');
      return;
    }
    if (!this.excelFilePath) {
      window.KAIRToast.show('No hay archivo de Excel cargado', 'warning');
      return;
    }

    this._evidenciaCap = cap;
    this._evidenciaFiles = [];

    const modal = document.getElementById('evidenciaModal');
    const nameEl = document.getElementById('evidencia-cap-name');
    const countEl = document.getElementById('evidenciaCount');
    const listEl = document.getElementById('evidenciaList');

    if (!modal || !nameEl || !listEl) return;

    nameEl.textContent = cap.nombre;
    if (countEl) countEl.textContent = '...';

    listEl.innerHTML = `
      <div class="k-evidencia-empty">
        <i class="bi bi-hourglass-split"></i>
        Cargando archivos…
      </div>
    `;

    // Mover el modal al body para escapar de scope CSS (igual que trainingModal)
    if (modal.parentNode !== document.body) {
      const computed = getComputedStyle(this.container);
      const cssVars = [
        '--k-primary', '--k-primary-hover', '--k-primary-light',
        '--k-success', '--k-success-light',
        '--k-warning', '--k-warning-light',
        '--k-danger',  '--k-danger-light',
        '--k-info',    '--k-info-light',
        '--k-bg-app',  '--k-bg-card', '--k-border',
        '--k-text-main', '--k-text-muted',
        '--k-radius-md', '--k-radius-lg'
      ];
      cssVars.forEach(v => {
        const val = computed.getPropertyValue(v).trim();
        if (val) modal.style.setProperty(v, val);
      });
      document.body.appendChild(modal);
    }

    modal.classList.add('open');

    await this._loadEvidenciaFiles(cap);
  }

  closeEvidenciaModal() {
    const modal = document.getElementById('evidenciaModal');
    if (modal) modal.classList.remove('open');
    this._evidenciaCap = null;
    this._evidenciaFiles = [];
  }

  async _loadEvidenciaFiles(cap) {
    const folder = this._getEvidenciaFolder(cap);
    const listEl = document.getElementById('evidenciaList');
    const countEl = document.getElementById('evidenciaCount');
    if (!folder || !listEl) return;

    try {
      const result = await window.electronAPI.listProviderFiles(folder);
      const files = (result && result.success) ? result.files : [];

      this._evidenciaFiles = files;
      this._evidenciasCache.set(cap.id, files.length);

      if (countEl) countEl.textContent = files.length;

      if (files.length === 0) {
        listEl.innerHTML = `
          <div class="k-evidencia-empty">
            <i class="bi bi-inbox"></i>
            No hay archivos cargados todavía. Arrastrá un PDF o hacé clic en la zona de arriba.
          </div>
        `;
      } else {
        listEl.innerHTML = '';
        files.forEach(file => listEl.appendChild(this._renderEvidenciaItem(file, cap)));
      }

      // Si la tabla está visible, refrescar el badge
      if (this.currentView === 'trainings') this.renderTable();
    } catch (error) {
      console.error('[EVIDENCIA] Error listando archivos:', error);
      listEl.innerHTML = `
        <div class="k-evidencia-empty">
          <i class="bi bi-exclamation-triangle"></i>
          Error al listar los archivos.
        </div>
      `;
    }
  }

  _renderEvidenciaItem(file, cap) {
    const div = document.createElement('div');
    div.className = 'k-evidencia-item';

    const iconClass = this._evidenciaIconClass(file.name);
    const [cls, iconName] = iconClass.split(' ');

    const safeName = file.name.replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const size = this._formatBytes(file.size);
    const modified = file.modified ? new Date(file.modified).toLocaleString('es-ES') : '';

    div.innerHTML = `
      <div class="k-evidencia-item-icon ${cls}">
        <i class="bi ${iconName}"></i>
      </div>
      <div class="k-evidencia-item-info">
        <div class="k-evidencia-item-name" title="${safeName}">${safeName}</div>
        <div class="k-evidencia-item-meta">${size}${modified ? ' · ' + modified : ''}</div>
      </div>
      <div class="k-evidencia-item-actions">
        <button class="k-btn k-btn-outline k-btn-icon ev-open-btn"
                data-name="${safeName.replace(/"/g, '&quot;')}"
                title="Abrir archivo">
          <i class="bi bi-box-arrow-up-right"></i>
        </button>
        <button class="k-btn k-btn-outline k-btn-icon ev-delete-btn"
                style="color:var(--k-danger);border-color:var(--k-danger);"
                data-name="${safeName.replace(/"/g, '&quot;')}"
                title="Eliminar archivo (a papelera)">
          <i class="bi bi-trash"></i>
        </button>
      </div>
    `;

    div.querySelector('.ev-open-btn').addEventListener('click', () => {
      this._openEvidenciaFile(cap, file.name);
    });

    div.querySelector('.ev-delete-btn').addEventListener('click', () => {
      this._confirmDeleteEvidencia(cap, file.name);
    });

    return div;
  }

  _confirmDeleteEvidencia(cap, fileName) {
    this.showConfirmModal({
      title: 'Eliminar evidencia',
      message: `¿Eliminar "${fileName}"?`,
      warning: 'El archivo se moverá a la Papelera de Reciclaje de Windows (recuperable).',
      acceptLabel: 'Eliminar',
      acceptIcon: 'bi-trash',
      onAccept: () => this._removeEvidenciaFile(cap, fileName)
    });
  }

  async _uploadEvidenciaFiles(cap, files) {
    if (this._evidenciaUploading) {
      window.KAIRToast.show('Hay una subida en curso, esperá unos segundos', 'warning');
      return;
    }

    // Validar tipos MIME / extensiones
    const allowedExts = ['pdf', 'jpg', 'jpeg', 'png', 'gif', 'doc', 'docx', 'webp', 'bmp'];
    const validFiles = files.filter(f => {
      const ext = (f.name.split('.').pop() || '').toLowerCase();
      return allowedExts.includes(ext);
    });

    if (validFiles.length === 0) {
      window.KAIRToast.show('Ningún archivo tiene un formato permitido', 'warning');
      return;
    }
    if (validFiles.length !== files.length) {
      window.KAIRToast.show(`${files.length - validFiles.length} archivo(s) ignorado(s) por formato`, 'info');
    }

    let folder;
    try {
      // ✏️ FIX: el backend `copy-file-to-provider-folder` NO crea carpetas,
      // solo escribe. Hay que asegurar la existencia de la ruta primero.
      folder = await this._ensureEvidenciaFolders(cap);
    } catch (err) {
      console.error('[EVIDENCIA] Error creando carpetas:', err);
      window.KAIRToast.show(`No se pudo preparar la carpeta: ${err.message}`, 'danger');
      return;
    }

    if (!folder) {
      window.KAIRToast.show('No se pudo determinar la carpeta de evidencias', 'danger');
      return;
    }

    this._evidenciaUploading = true;
    const total = validFiles.length;
    let success = 0;
    let errors = 0;

    window.KAIRToast.show(`Subiendo ${total} archivo(s)…`, 'info');

    try {
      for (let i = 0; i < total; i++) {
        const file = validFiles[i];
        try {
          // Asegurar unicidad del nombre
          const finalName = await this._ensureUniqueName(folder, file.name);

          // Convertir a base64 (sin prefijo data:...)
          const base64 = await this._fileToBase64(file);

          const res = await window.electronAPI.copyFileToProviderFolder(
            base64, folder, finalName, file.type || ''
          );

          if (res && res.success) success++;
          else {
            errors++;
            console.error('[EVIDENCIA] Backend rechazó el archivo', file.name, res?.error);
          }
        } catch (err) {
          console.error('[EVIDENCIA] Error subiendo', file.name, err);
          errors++;
        }
      }

      if (success > 0) {
        window.KAIRToast.show(`${success} archivo(s) subido(s)${errors ? `, ${errors} con error` : ''}`, success === total ? 'success' : 'warning');
      } else if (errors > 0) {
        window.KAIRToast.show('No se pudo subir ningún archivo', 'danger');
      }

      await this._loadEvidenciaFiles(cap);
    } finally {
      this._evidenciaUploading = false;
    }
  }

  /**
   * Si ya existe `name` en `folder`, devuelve `name (2).ext`, `name (3).ext`, etc.
   */
  async _ensureUniqueName(folder, name) {
    try {
      const res = await window.electronAPI.listProviderFiles(folder);
      const existing = (res && res.success) ? new Set((res.files || []).map(f => f.name)) : new Set();
      if (!existing.has(name)) return name;

      const lastDot = name.lastIndexOf('.');
      const base = lastDot > 0 ? name.substring(0, lastDot) : name;
      const ext  = lastDot > 0 ? name.substring(lastDot) : '';

      let counter = 2;
      let candidate = `${base} (${counter})${ext}`;
      while (existing.has(candidate) && counter < 1000) {
        counter++;
        candidate = `${base} (${counter})${ext}`;
      }
      return candidate;
    } catch (e) {
      return name;
    }
  }

  _fileToBase64(file) {
    return new Promise((resolve, reject) => {
      // Mismo patrón que evaluacion-proveedores: arrayBuffer → bytes → btoa
      // (más robusto con archivos grandes que FileReader.readAsDataURL)
      file.arrayBuffer()
        .then(arrayBuffer => {
          try {
            const bytes = new Uint8Array(arrayBuffer);
            let binary = '';
            for (let i = 0; i < bytes.byteLength; i++) {
              binary += String.fromCharCode(bytes[i]);
            }
            resolve(btoa(binary));
          } catch (err) {
            reject(err);
          }
        })
        .catch(reject);
    });
  }

  async _removeEvidenciaFile(cap, fileName) {
    const folder = this._getEvidenciaFolder(cap);
    if (!folder) return;

    const sep = folder.includes('\\') ? '\\' : '/';
    const fullPath = folder + sep + fileName;

    window.KAIRToast.show('Eliminando archivo…', 'info');

    try {
      // Reusar delete-document del main (usa shell.trashItem, amigable con Google Drive)
      const res = await window.electronAPI.deleteDocument(fullPath);
      if (res && res.success) {
        window.KAIRToast.show(`"${fileName}" movido a papelera`, 'success');
        await this._loadEvidenciaFiles(cap);
      } else {
        window.KAIRToast.show(`Error al eliminar: ${res?.error || 'desconocido'}`, 'danger');
      }
    } catch (err) {
      console.error('[EVIDENCIA] Error eliminando', fileName, err);
      window.KAIRToast.show('Error inesperado al eliminar', 'danger');
    }
  }

  async _openEvidenciaFile(cap, fileName) {
    const folder = this._getEvidenciaFolder(cap);
    if (!folder) return;
    const sep = folder.includes('\\') ? '\\' : '/';
    const fullPath = folder + sep + fileName;

    try {
      const res = await window.electronAPI.openFile(fullPath);
      if (res && !res.success) {
        window.KAIRToast.show(`No se pudo abrir: ${res.error || 'desconocido'}`, 'danger');
      }
    } catch (err) {
      console.error('[EVIDENCIA] Error abriendo', fileName, err);
      window.KAIRToast.show('Error al abrir el archivo', 'danger');
    }
  }

  // ===== FIN GESTIÓN DE EVIDENCIAS =====

  formatDate(dateString) {
        if (!dateString || dateString === 'No especificada') return '-';
        const date = new Date(dateString.replace(/-/g, '/'));
        // "20 feb 2026" → "20 Feb 2026" (mes capitalizado, formato corto premium)
        const s = date.toLocaleDateString('es-ES', { year: 'numeric', month: 'short', day: 'numeric' });
        const parts = s.replace(/\./g, '').split(' ');
        if (parts.length >= 3) parts[1] = parts[1].charAt(0).toUpperCase() + parts[1].slice(1);
        return parts.join(' ');
    }
}

window.CapacitacionesComponent = CapacitacionesComponent;