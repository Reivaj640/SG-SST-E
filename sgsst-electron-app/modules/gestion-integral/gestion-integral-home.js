// gestion-integral-home.js - Componente para el home del módulo "Gestión Integral"
// 📦754 · Rediseño premium visual (header minimal + hero + 3 metric cards + chart + radar + grid).

class GestionIntegralHome {
    constructor(container, moduleName, submodules, companyName) {
        this.container = container;
        this.moduleName = moduleName;
        this.submodules = submodules;
        // 📦748 · Aceptar currentCompany como parámetro del shell (misma forma que Recursos).
        this.currentCompany = companyName || this.getCurrentCompany() || null;
        this.gestionIntegralStats = null;
    }

    getCurrentCompany() {
        if (window.currentCompany && window.currentCompany !== 'default_company') return window.currentCompany;
        if (window.rendererState && window.rendererState.selectedCompany) return window.rendererState.selectedCompany;
        if (window.currentModule && window.currentModule.company) return window.currentModule.company;
        const domCompany = document.getElementById('company-name');
        if (domCompany && domCompany.textContent && domCompany.textContent !== 'Empresa') return domCompany.textContent.trim();
        return 'default_company';
    }

    async render() {
        this.container.innerHTML = '';
        this.currentCompany = this.getCurrentCompany();

        // 1. Inyectar Estilos K+AIR
        this.injectStyles();

        // 2. Layout
        const layout = document.createElement('div');
        layout.className = 'k-app-layout';
        layout.style.cssText = 'height: 100%; display: flex; flex-direction: column; min-height: 0;';

        // Header (📦754 — minimal: solo breadcrumb + H1, escala fluido)
        const header = document.createElement('header');
        header.className = 'kair-page-header';
        header.innerHTML = `
            <div class="kair-page-title-block">
                <div class="kair-breadcrumb">
                    <span>Inicio</span><span>/</span>
                    <span>Gestión</span><span>/</span>
                    <span>Integral</span>
                </div>
                <h1>Gestión Integral</h1>
            </div>
        `;
        layout.appendChild(header);

        // Contenedor Principal
        const contentContainer = document.createElement('div');
        contentContainer.className = 'gestion-integral-home';
        contentContainer.id = 'app-container';

        // Área Principal
        const mainArea = document.createElement('div');
        mainArea.className = 'main-area';
        mainArea.style.flex = '1';

        // 📦491 — Skeleton mientras cargan estadísticas de Gestión Integral (4 widgets + 1 chart)
                // 📦756 — Esqueleto del home con las MISMAS clases y espacios que el contenido real
        // (hero + 3 metricas + 2 tarjetas + grilla de submodulos). Antes era
        // KairSkeleton.kpiStrip(N) [+ chartBars], que dibujaba 4 tarjetas genéricas de otra
        // forma/radio/alto: al llegar los datos TODO saltaba de lugar.
        mainArea.innerHTML = KairSkeleton.home({ metrics: 3, rows: 4, modules: 6 });

        // 📦491-fix — Agregar al DOM ANTES del await para que el skeleton sea visible
        contentContainer.appendChild(mainArea);
        layout.appendChild(contentContainer);
        this.container.appendChild(layout);

        // 📦491-fix — Retardo de 200ms para que el browser pinte el skeleton y el ojo lo registre
        // antes de que JS continue con la carga. Sin esto, el skeleton se borra antes de verse.
        await new Promise(r => setTimeout(r, 200));

        // 0. Cargar estadísticas reales de Gestión Integral (skeleton visible durante la espera)
        await this.loadGestionIntegralStats();

        // 1. Renderizar contenido (limpia el skeleton y pinta widgets reales)
        await this.renderMainArea(mainArea);

        // 📦754 · El rediseño premium usa SVG (renderChartPlan) en vez de Chart.js.
        // initCharts ya no aplica — los canvases del layout legacy no existen en el nuevo home.
        // setTimeout(() => this.initCharts(), 100); // 📦754 — deshabilitado por rediseño premium
    }

    injectStyles() {
        const styleId = 'k-air-gestion-integral-styles-v2';
        const oldStyle = document.getElementById(styleId);
        if (oldStyle) oldStyle.remove();

        const style = document.createElement('style');
        style.id = styleId;
        style.textContent = `
            /* =========================================
               1. SISTEMA VISUAL K+AIR (OFICIAL — GESTIÓN INTEGRAL)
               ========================================= */
            .gestion-integral-home {
                /* Scope vars legacy (compatibilidad con widgets individuales) */
                --k-primary: #174ea6;
                --k-primary-hover: #185abd;
                --k-primary-light: rgba(23, 78, 166, 0.1);
                --k-success: #28a745;
                --k-success-light: rgba(40, 167, 69, 0.1);
                --k-warning: #ffc107;
                --k-warning-light: rgba(255, 193, 7, 0.1);
                --k-danger: #dc3545;
                --k-danger-light: rgba(220, 53, 69, 0.1);
                --k-bg-card: #ffffff;
                --k-border: #e9ecef;
                --k-text-main: #212529;
                --k-text-muted: #6c757d;
                --k-shadow-sm: 0 0.125rem 0.25rem rgba(0, 0, 0, 0.075);

                /* Scroll interno (mismo patrón que Recursos) */
                height: 100%;
                overflow: hidden auto;
                background: #f8f9fa;
                padding: clamp(15px, 1.8vw, 22px);
                box-sizing: border-box;
            }
            .gestion-integral-home .main-area {
                flex: 1 1 auto;
                min-height: 0;
                overflow-y: auto;
            }
            /* =====================================================
               📦1121 · Card KPI v2 — la "card dentro de card" en la
               tira del hero. El mismo diseno del piloto de Recursos
               (📦1113) y de las rondas de Capacitaciones (📦1119) y
               Objetivos y Metas (📦1120): la EXTERNA toma el tono
               suave y envuelve a la INTERNA (clara), que lleva el
               diseno (rotulo, valor + chip, bajada y curva). El pie
               "Ver detalle" vive en la externa, fuera de la interna.
               Todos los colores salen de tokens: el modo oscuro se
               invierte solo y este modulo NO necesita un bloque de
               tema nuevo.
               ===================================================== */
            .gestion-integral-home .kair-health .kair-metric-card.kair-metric-card--v2 {
                --kgi-gap: clamp(8px, 0.85vw, 11px);
                --kgi-pad-x: clamp(15px, 1.6vw, 18px);
                padding: var(--kgi-gap) var(--kgi-gap) 0;
                min-height: clamp(200px, 17vw, 224px);
                background: var(--kair-soft);
                border-color: var(--kair-line);
                gap: 0;
                justify-content: flex-start;
            }
            /* 📦1121 · El esqueleto (skeleton) usa la clase REAL .kair-metric-card,
               asi que su alto tiene que ser el de la card nueva: si no, al llegar
               los datos TODO salta de lugar. El alto vive en el ambito del modulo
               (styles.css es de los 7 homes y no se toca). */
            .gestion-integral-home .kair-health .kair-metric-card {
                min-height: clamp(200px, 17vw, 224px);
            }
            .gestion-integral-home .kair-health .kair-metric-card--v2 .kair-metric-inner {
                flex: 1 1 auto;
                min-height: 0;
                display: flex;
                flex-direction: column;
                background: var(--kair-card);
                border: 1px solid var(--kair-line);
                border-radius: calc(var(--kair-radius-card) - 6px);
                padding: clamp(14px, 1.5vw, 18px) var(--kgi-pad-x) clamp(12px, 1.3vw, 15px);
            }
            .gestion-integral-home .kair-health .kair-metric-card--v2 .kair-metric-row {
                display: flex;
                align-items: baseline;
                gap: 8px;
                flex-wrap: wrap;
                margin-top: clamp(9px, 1.2vw, 14px);
            }
            .gestion-integral-home .kair-health .kair-metric-card--v2 .kair-metric-value { margin-top: 0; }
            .gestion-integral-home .kair-health .kair-metric-card--v2 .kair-metric-desc { margin: 4px 0 0; }
            .gestion-integral-home .kair-health .kair-metric-card--v2 .kair-metric-unit {
                font: 600 clamp(13px, 1.2vw, 16px) var(--kair-font-ui);
                color: var(--kair-muted);
                margin-left: 2px;
            }
            .gestion-integral-home .kair-health .kair-metric-badge {
                font: 700 11px/1 var(--kair-font-ui);
                letter-spacing: 0.2px;
                padding: 4px 8px;
                border-radius: var(--kair-radius-pill);
                background: var(--kair-green-soft);
                color: var(--kair-green-text);
                white-space: nowrap;
            }
            .gestion-integral-home .kair-health .kair-metric-badge--warning {
                background: var(--kair-amber-soft);
                color: var(--kair-amber-text);
            }
            .gestion-integral-home .kair-health .kair-metric-badge--danger {
                background: var(--kair-red-soft);
                color: var(--kair-red-text);
            }
            .gestion-integral-home .kair-health .kair-metric-badge--slate {
                background: var(--kair-slate-soft);
                color: var(--kair-slate);
            }
            /* La curva se pega al fondo de la card interna (margin-top:auto): las
               3 cards alinean su curva abajo, como en la referencia. */
            .gestion-integral-home .kair-health .kair-metric-card--v2 .kair-spark {
                margin-top: auto;
                padding-top: 12px;
                color: var(--kair-mint);
            }
            .gestion-integral-home .kair-health .kair-spark__svg {
                display: block;
                width: 100%;
                height: auto;
                overflow: visible;
            }
            .gestion-integral-home .kair-health .kair-metric-foot {
                margin: 0 calc(var(--kgi-gap) * -1);
                padding: 11px calc(var(--kgi-gap) + var(--kgi-pad-x)) 13px;
                width: 100%;
                box-sizing: border-box;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
                background: none;
                border: 0;
                border-top: 1px solid var(--kair-line-soft);
                color: var(--kair-muted);
                font: 600 12px var(--kair-font-ui);
                text-align: left;
                cursor: pointer;
                transition: var(--kair-transition);
            }
            .gestion-integral-home .kair-health .kair-metric-foot:hover { color: var(--kair-blue); }
            .gestion-integral-home .kair-health .kair-metric-foot__arrow { transition: transform var(--kair-transition); }
            .gestion-integral-home .kair-health .kair-metric-foot:hover .kair-metric-foot__arrow { transform: translateX(3px); }
            .gestion-integral-home .kair-health .kair-metric-foot:focus-visible {
                outline: 2px solid var(--kair-blue);
                outline-offset: -2px;
            }
            /* 📦1121 · El destello del pie al llegar al detalle. Es SUYO: la clase
               cap-kpi-flash vive en el CSS de Capacitaciones y este modulo no la
               carga. */
            .gestion-integral-home .kair-card.gi-kpi-flash { animation: gi-kpi-flash 1.4s ease-out; }
            @keyframes gi-kpi-flash {
                0% { box-shadow: 0 0 0 3px var(--kair-blue-soft); }
                100% { box-shadow: 0 0 0 3px transparent; }
            }
        `;
        document.head.appendChild(style);
    }

    /**
     * 📦754-fix · Cargar estadísticas reales de Gestión Integral.
     * Restaurado del backup pre-rediseno (mi script Python lo eliminó al reescribir).
     * Si el IPC `getGestionIntegralStats` no existe en window.electronAPI, el fallback
     * seguro deja `this.gestionIntegralStats = null` y el render usa defaults.
     */
    async loadGestionIntegralStats() {
        try {
            console.log('🔄 [GestionIntegralHome] Cargando estadísticas para:', this.currentCompany);

            if (window.electronAPI && window.electronAPI.getGestionIntegralStats) {
                const result = await window.electronAPI.getGestionIntegralStats(this.currentCompany);
                if (result.success) {
                    this.gestionIntegralStats = result.stats;
                    console.log('✅ [GestionIntegralHome] Estadísticas cargadas:', this.gestionIntegralStats);
                } else {
                    console.warn('⚠️ [GestionIntegralHome] Error cargando estadísticas:', result.error);
                    this.gestionIntegralStats = null;
                }
            }
        } catch (error) {
            console.error('❌ [GestionIntegralHome] Error cargando estadísticas:', error);
            this.gestionIntegralStats = null;
        }
    }

    async renderMainArea(container) {
        // 📦491-fix — Limpiar skeleton antes de pintar widgets reales
        container.innerHTML = '';

        // Stats reales del módulo (con fallbacks seguros)
        const stats = this.gestionIntegralStats || {};
        const politica = stats.politica || { estado: 'No disponible', actualizada: null };
        const objetivos = stats.objetivos || { total: 0, cumplidos: 0, porcentaje: 0 };
        const plan_trabajo = stats.plan_trabajo || {
            totalActividades: 0,
            actividadesEjecutadas: 0,
            actividadesPendientes: 0,
            actividadesProgramadas: 0,
            porcentajeAvance: 0,
            /* 📦1182 · Lo que se MUESTRA es por celdas, igual que el módulo. */
            celdasProgramadas: 0,
            celdasEjecutadas: 0,
            celdasPendientes: 0,
            celdasVencidas: 0,
            porcentajeAvanceCeldas: 0,
            ultimoMesRegistrado: null,
            estado: 'warning'
        };
        const rendicion = stats.rendicion_cuentas || { actas_realizadas: 0 };
        const cambios = stats.cambios || {
            pipeline: { solicitud: 0, evaluacion: 0, aprobado: 0, ejecucion: 0, cerrado: 0 },
            total: 0,
            pending: 0,
            disponible: false
        };
        const evaluacion = stats.evaluacion_inicial || {
            disponible: false,
            combinado: { cumplimiento: 0 }
        };

        // 📦754 · cumplimientoGeneral: score compuesto del módulo.
        // Promedio simple de los componentes disponibles, excluyendo los sin datos.
        const cumplimientoPlan = plan_trabajo.celdasProgramadas > 0 ? plan_trabajo.porcentajeAvanceCeldas : null;
        const cumplimientoObjetivos = objetivos.total > 0 ? objetivos.porcentaje : null;
        const cumplimientoEvaluacion = evaluacion.disponible ? (evaluacion.combinado.cumplimiento || 0) : null;
        const politicaOk = politica.actualizada === true ? 100 : (politica.actualizada === false ? 0 : null);
        const rendicionOk = rendicion.actas_realizadas > 0 ? 100 : 0;
        const cambiosOk = cambios.total > 0 ? (cambios.pending === 0 ? 100 : 0) : null;
        const compGeneralArr = [cumplimientoPlan, cumplimientoObjetivos, cumplimientoEvaluacion, politicaOk, rendicionOk, cambiosOk].filter(function (v) { return v !== null; });
        const cumplimientoGeneral = compGeneralArr.length > 0
            ? Math.round(compGeneralArr.reduce(function (a, b) { return a + b; }, 0) / compGeneralArr.length)
            : 0;

        // 1) HERO STRIP
        const health = document.createElement('section');
        health.className = 'kair-health';

        const hero = document.createElement('article');
        hero.className = 'kair-hero-card';
        const heroMsg = cumplimientoGeneral >= 80
            ? 'Tu sistema va por buen camino.'
            : cumplimientoGeneral >= 50
                ? 'Hay áreas que necesitan atención este mes.'
                : 'Atención: hay actividades críticas pendientes.';
        // 📦754 · Tareas pendientes: incluye TODOS los pendientes del módulo
        const tareasPendientes = (plan_trabajo.celdasPendientes || 0) +
            (cambios.pending || 0) +
            (rendicion.actas_realizadas > 0 ? 0 : 1) +
            (politica.actualizada === false ? 1 : 0);
        hero.innerHTML = ''
            + '<div class="kair-hero-eyebrow">Estado general</div>'
            + '<h2>' + heroMsg + '</h2>'
            + '<p class="kair-hero-msg">Hay ' + tareasPendientes + ' pendientes que necesitan atención este mes.</p>'
            + '<div class="kair-hero-score">' + cumplimientoGeneral + '%<span>cumplimiento</span></div>';
        health.appendChild(hero);

        const planPct = cumplimientoPlan || 0;
        const objetivosPct = cumplimientoObjetivos || 0;
        const evaluacionPct = cumplimientoEvaluacion || 0;
        // 📦1121 · La barra sale y su dato pasa al CHIP. El tono sale de las MISMAS
        // reglas que usaba la barra (ok / warning / danger), asi que el color no
        // cambia: solo cambia donde se lee. Y si no hay dato, NO es un 0: el chip
        // dice "Sin datos" y la curva no se dibuja.
        const planSinDatos = !(plan_trabajo.celdasProgramadas > 0);
        const objetivosSinDatos = !(objetivos.total > 0);
        const evaluacionSinDatos = !evaluacion.disponible;
        const planTone = planPct >= 70 ? '' : planPct >= 40 ? 'warning' : 'danger';
        const objetivosTone = objetivosPct >= 70 ? '' : objetivosPct >= 40 ? 'warning' : 'danger';
        const criticos = (evaluacion.combinado && evaluacion.combinado.hallazgosCriticos) || 0;

        health.appendChild(this.renderMetricCard({
            id: 'gi-card-plan',
            label: 'Plan de trabajo anual',
            valueHTML: (plan_trabajo.celdasEjecutadas || 0) + ' <small>/ ' + (plan_trabajo.celdasProgramadas || 0) + '</small>',
            desc: 'Celdas cumplidas del plan',
            chipHTML: this._chipHTML(planSinDatos ? 'slate' : planTone, planSinDatos ? 'Sin datos' : planPct + '% de avance'),
            sparkId: 'gi-spark-plan',
            foot: 'plan'
        }));
        health.appendChild(this.renderMetricCard({
            id: 'gi-card-objetivos',
            label: 'Objetivos SST',
            valueHTML: (objetivos.cumplidos || 0) + ' <small>/ ' + (objetivos.total || 0) + '</small>',
            desc: 'Indicadores cumplidos',
            chipHTML: this._chipHTML(objetivosSinDatos ? 'slate' : objetivosTone, objetivosSinDatos ? 'Sin datos' : objetivosPct + '% de cumplimiento'),
            sparkId: 'gi-spark-objetivos',
            foot: 'objetivos'
        }));
        health.appendChild(this.renderMetricCard({
            id: 'gi-card-evaluacion',
            label: 'Evaluación inicial',
            valueHTML: evaluacionPct.toFixed(1) + '<span class="kair-metric-unit">%</span>',
            desc: 'Cumplimiento combinado',
            chipHTML: this._chipHTML(evaluacionSinDatos ? 'slate' : (criticos > 0 ? 'danger' : ''), evaluacionSinDatos ? 'Sin datos' : (criticos > 0 ? criticos + ' hallazgos críticos' : 'Sin hallazgos críticos')),
            sparkId: 'gi-spark-evaluacion',
            foot: 'evaluacion'
        }));
        container.appendChild(health);
        // 📦1121 · Las curvas y los pies de las 3 tarjetas de la tira.
        this._pintarCurvas(plan_trabajo, objetivos, evaluacion);
        this._initKpiFoots();


        // 2) CONTENT GRID: chart + radar
        const content = document.createElement('section');
        content.className = 'kair-content';

        const chartCard = document.createElement('article');
        chartCard.className = 'kair-card';
        chartCard.innerHTML = ''
            + '<div class="kair-row-title">'
            + '  <div>'
            + '    <h3>Ejecución del Plan Anual</h3>'
            + '    <div class="kair-card-hint">Avance anual · celdas cumplidas vs pendientes</div>'
            + '  </div>'
            + '</div>'
            + '<div class="kair-chart kair-chart--flow" id="kair-chart-plan"></div>';
        content.appendChild(chartCard);

        const radarCard = document.createElement('article');
        radarCard.className = 'kair-card';
        radarCard.innerHTML = ''
            + '<div class="kair-row-title">'
            + '  <div>'
            + '    <h3>En tu radar</h3>'
            + '    <div class="kair-card-hint">Requieren gestión este mes</div>'
            + '  </div>'
            + '</div>'
            + this.buildRadarTasks();
        content.appendChild(radarCard);

        container.appendChild(content);

        // 3) GRID: módulos
        const modules = document.createElement('section');
        modules.className = 'kair-modules';
        const modulesCard = document.createElement('article');
        modulesCard.className = 'kair-card';
        modulesCard.innerHTML = ''
            + '<div class="kair-row-title">'
            + '  <div>'
            + '    <h3>Explorar submódulos</h3>'
            + '    <div class="kair-card-hint">Gestiona la documentación y evidencias de tu sistema.</div>'
            + '  </div>'
            + '  <button class="kair-btn kair-btn-ghost">Ver todos</button>'
            + '</div>'
            + '<div class="kair-module-grid" id="kair-submodules-grid"></div>';
        modules.appendChild(modulesCard);
        container.appendChild(modules);

        // Renderizar chart SVG y submódulos (data-driven, después del DOM)
        this.renderChartPlan(plan_trabajo);
        this.renderSubmodulesGrid();
    }

    /**
     * 📦1121 · La tarjeta de metrica de la tira del hero, ahora "card dentro de
     * card". La EXTERNA (kair-metric-card--v2) toma el tono suave y envuelve a
     * la INTERNA (kair-metric-inner, clara), que lleva el diseno: rotulo, valor
     * + chip, bajada y curva. El pie "Ver detalle" vive en la externa, FUERA de
     * la interna (es la regla del piloto de Recursos 📦1113).
     */
    renderMetricCard(opts) {
        var label = opts.label;
        var valueHTML = opts.valueHTML;
        var desc = opts.desc;
        var chipHTML = opts.chipHTML || '';
        var card = document.createElement('article');
        card.className = 'kair-metric-card kair-metric-card--v2';
        if (opts.id) card.id = opts.id;
        card.innerHTML = ''
            + '<div class="kair-metric-inner">'
            + '  <span class="kair-metric-head">' + label + '</span>'
            + '  <div class="kair-metric-row">'
            + '    <div class="kair-metric-value">' + valueHTML + '</div>'
            + '    ' + chipHTML
            + '  </div>'
            + '  <p class="kair-metric-desc">' + desc + '</p>'
            + '  <div class="kair-spark" id="' + (opts.sparkId || '') + '"></div>'
            + '</div>'
            + '<button type="button" class="kair-metric-foot" data-gi-foot="' + (opts.foot || '') + '">'
            + '  <span>Ver detalle</span><span class="kair-metric-foot__arrow" aria-hidden="true">&rarr;</span>'
            + '</button>';
        return card;
    }

    /**
     * 📦1121 · El chip de la tarjeta. El tono decide el color: sin tono es el
     * verde (que ya trae el chip base), 'warning' ambar, 'danger' rojo y
     * 'slate' el neutro de "sin dato".
     */
    _chipHTML(tone, text) {
        return '<span class="kair-metric-badge' + (tone ? ' kair-metric-badge--' + tone : '') + '">' + text + '</span>';
    }

    /**
     * 📦1121 · Las 3 series de la tira. Cada una sale de los MISMOS datos que
     * pinta el numero de su tarjeta (una sola verdad):
     *   · Plan de trabajo: el avance ACUMULADO mes a mes (avancePorMes), que
     *     termina en el mismo % que el chip. La ventana va de enero al mes en
     *     curso: los meses que todavia no llegan NO son un dato.
     *   · Objetivos SST: el % de cumplimiento de cada principio (solo los que
     *     tienen indicadores: un principio sin indicadores no es un 0, es
     *     ausencia de dato).
     *   · Evaluacion inicial: el % de cada fuente (Ministerio y ARL), que es de
     *     donde sale el combinado.
     */
    _seriesTira(plan_trabajo, objetivos, evaluacion) {
        var plan = plan_trabajo || {};
        var obj = objetivos || {};
        var ev = evaluacion || {};

        var planSerie = [];
        var avance = Array.isArray(plan.avancePorMes) ? plan.avancePorMes : [];
        var mesActual = Number(plan.currentMonthIdx);
        if (!isFinite(mesActual) || mesActual < 0) mesActual = new Date().getMonth();
        var ventana = Math.min(avance.length, mesActual + 1);
        for (var m = 0; m < ventana; m++) {
            var v = Number(avance[m]);
            if (isFinite(v)) planSerie.push(v);
        }

        var objSerie = [];
        var porPrincipio = obj.porPrincipio || {};
        for (var pid = 1; pid <= 4; pid++) {
            var p = porPrincipio[pid];
            if (!p) continue;
            if (!(Number(p.total) > 0)) continue;
            var pct = Number(p.porcentaje);
            if (!isFinite(pct)) continue;
            objSerie.push(pct);
        }

        var evSerie = [];
        var fuentes = ['ministerio', 'arl'];
        for (var f = 0; f < fuentes.length; f++) {
            var fuente = ev[fuentes[f]];
            if (!fuente || !fuente.disponible) continue;
            var c = Number(fuente.cumplimiento);
            if (!isFinite(c)) continue;
            evSerie.push(c);
        }

        return { plan: planSerie, objetivos: objSerie, evaluacion: evSerie };
    }

    /**
     * 📦1121 · Curva SVG nativa (design_system §5.8). Escala UNIFORME: el viewBox
     * es fijo y el CSS pone width:100% + height:auto, asi que la curva llena el
     * ancho sin deformar el punto final (el dibujo nunca se estira: el viewBox
     * es fijo y el alto sale de la proporcion).
     *
     * El `tope` es el maximo de la escala: las 3 curvas de esta tira son
     * PORCENTAJES, asi que su techo es 100. Sin tope fijo, una serie de 80 y 95
     * se dibujaria pegada al borde y pareceria 100/100.
     * Sin dato no hay curva: se dibuja una linea de puntos, nunca un invento.
     */
    _curvaSVG(vals, uid, tope) {
        var W = 200, H = 34, PADX = 8, PADY = 5;
        var baseY = H - PADY;
        var serie = (vals || []).map(function (v) { return Number(v) || 0; });
        if (tope) serie = serie.map(function (v) { return Math.max(0, Math.min(v, tope)); });
        var max = tope ? tope : (serie.length ? Math.max.apply(null, serie) : 0);

        if (serie.length < 2) {
            if (serie.length === 1) {
                // Un solo dato: se dibuja el punto (con su halo), no una linea de
                // puntos. "Sin serie" seria mentir: hay un valor medido.
                var x1 = (W / 2).toFixed(1);
                var y1 = (max > 0 ? baseY - (serie[0] / max) * (baseY - PADY) : baseY).toFixed(1);
                return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="kair-spark__svg" aria-hidden="true">'
                    + '<circle class="kair-spark__halo" cx="' + x1 + '" cy="' + y1 + '" r="6" fill="currentColor" opacity="0.16" />'
                    + '<circle class="kair-spark__dot" cx="' + x1 + '" cy="' + y1 + '" r="3.2" fill="currentColor" />'
                    + '</svg>';
            }
            return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="kair-spark__svg" aria-hidden="true">'
                + '<line x1="0" y1="' + baseY + '" x2="' + W + '" y2="' + baseY + '" '
                + 'stroke="var(--kair-line)" stroke-width="1.5" stroke-dasharray="3 4" />'
                + '</svg>';
        }

        var paso = (W - PADX * 2) / (serie.length - 1);
        var pts = serie.map(function (v, i) {
            return { x: PADX + i * paso, y: max > 0 ? baseY - (v / max) * (baseY - PADY) : baseY };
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
     * 📦1121 · Pinta las 3 curvas de la tira. Sin dato no hay curva: la serie
     * vacia se dibuja como linea de puntos (la "sin dato" del sistema).
     */
    _pintarCurvas(plan_trabajo, objetivos, evaluacion) {
        var series = this._seriesTira(plan_trabajo, objetivos, evaluacion);
        var mapa = {
            'gi-spark-plan': series.plan,
            'gi-spark-objetivos': series.objetivos,
            'gi-spark-evaluacion': series.evaluacion
        };
        var ids = ['gi-spark-plan', 'gi-spark-objetivos', 'gi-spark-evaluacion'];
        for (var i = 0; i < ids.length; i++) {
            var el = document.getElementById(ids[i]);
            if (!el) continue;
            el.innerHTML = this._curvaSVG(mapa[ids[i]], 'spk-' + ids[i], 100);
        }
    }

    /**
     * 📦1121 · Los pies de las 3 tarjetas. Cada uno va al detalle de SU dato:
     * el plan baja al grafico de ejecucion (scroll + destello) y los otros dos
     * abren su submodulo (2.2.1 Objetivos SST y 2.3.1 Evaluacion inicial del
     * SG-SST), que es lo que el home ya hacia con su grafica de objetivos.
     * Es navegacion LOCAL del shell: no hay postMessage.
     */
    _initKpiFoots() {
        var self = this;
        var botones = document.querySelectorAll('.gestion-integral-home .kair-metric-foot[data-gi-foot]');
        for (var i = 0; i < botones.length; i++) {
            botones[i].addEventListener('click', function () {
                var destino = this.getAttribute('data-gi-foot');
                if (destino === 'plan') {
                    var chart = document.getElementById('kair-chart-plan');
                    if (!chart) return;
                    var tarjeta = chart.closest ? chart.closest('.kair-card') : null;
                    chart.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    if (tarjeta) {
                        tarjeta.classList.add('gi-kpi-flash');
                        setTimeout(function () { tarjeta.classList.remove('gi-kpi-flash'); }, 1400);
                    }
                } else if (destino === 'objetivos') {
                    if (typeof showSubmoduleContent === 'function') {
                        showSubmoduleContent(self.container, self.moduleName, '2.2.1 Objetivos SST');
                    }
                } else if (destino === 'evaluacion') {
                    if (typeof showSubmoduleContent === 'function') {
                        showSubmoduleContent(self.container, self.moduleName, '2.3.1 Evaluación inicial del SG-SST');
                    }
                }
            });
        }
    }

    buildRadarTasks() {
        var stats = this.gestionIntegralStats || {};
        var tareas = [];
        var _push = function (t) { t.critica = !!t.critica; tareas.push(t); };

        // 📦829 — Estas SEIS señales son las mismas que empuja
        // getDashboardAlertas() (main.js) para el panel "Pendientes y Tareas"
        // del Inicio. Antes el home miraba tres y el dashboard ninguna, así que
        // los dos paneles se contradecían: el home decía "2 pendientes" y el
        // Inicio decía "0 punto(s) por gestionar" con el mismo filtro.
        // Si se agrega una señal acá hay que agregarla allá: lo comprueba
        // main/test-dashboard-tareas-gi.js.
        var politica = stats.politica || {};
        if (politica.actualizada === false) {
            _push({
                icon: '◷', bg: '#fff5e6', color: '#c28316', critica: false,
                title: 'Política del SG-SST',
                sub: 'Pendiente de actualización',
                status: 'Pendiente', statusClass: 'kair-status-pill--warn'
            });
        }

        var objetivos = stats.objetivos || {};
        if ((objetivos.total || 0) > 0 && (objetivos.cumplidos || 0) < objetivos.total) {
            _push({
                icon: '◷', bg: '#eef3ff', color: '#2057b8',
                critica: (objetivos.porcentaje || 0) < 50,
                title: 'Objetivos SST',
                sub: (objetivos.total - objetivos.cumplidos) + ' de ' + objetivos.total
                    + ' sin cumplir (' + (objetivos.porcentaje || 0) + '%)',
                status: 'Pendiente', statusClass: 'kair-status-pill--warn'
            });
        }

        var ei = (stats.evaluacion_inicial || {}).combinado || {};
        if ((ei.hallazgosCriticos || 0) > 0) {
            _push({
                icon: '◷', bg: '#fdecec', color: '#c0392b', critica: true,
                title: 'Evaluación inicial',
                sub: ei.hallazgosCriticos + ' hallazgos críticos sin cerrar',
                status: 'Crítico', statusClass: 'kair-status-pill--danger'
            });
        }

        var plan = stats.plan_trabajo || {};
        if ((plan.celdasPendientes || 0) > 0) {
            _push({
                icon: '◷', bg: '#eef7ee', color: '#2e7d32', critica: false,
                title: 'Plan de Trabajo',
                sub: plan.celdasPendientes + ' celdas pendientes ('
                    + (plan.porcentajeAvanceCeldas || 0) + '% de avance)',
                status: 'Pendiente', statusClass: 'kair-status-pill--warn'
            });
        }

        var rendicion = stats.rendicion_cuentas || {};
        // 📦829 — El dato tiene que existir, no solo el objeto.
        // calculateRendicionCuentasStats devuelve el objeto SIEMPRE, aun cuando
        // no encuentra la carpeta: comparar el 0 a secas le decia "Rendicion sin
        // actas" a una empresa que jamas la registro. La guarda mira disponible.
        if (rendicion.disponible && rendicion.actas_realizadas === 0) {
            _push({
                icon: '◷', bg: '#eff7f5', color: '#178666', critica: false,
                title: 'Rendición de cuentas',
                sub: 'Aún no hay actas registradas',
                status: 'Pendiente', statusClass: 'kair-status-pill--warn'
            });
        }

        var cambios = stats.cambios || {};
        if ((cambios.pending || 0) > 0) {
            _push({
                icon: '◷', bg: '#f0eaff', color: '#6b3fb8', critica: false,
                title: 'Gestión del Cambio',
                sub: cambios.pending + ' solicitudes en pipeline',
                status: 'Pendiente', statusClass: 'kair-status-pill--warn'
            });
        }

        if (tareas.length === 0) {
            tareas.push({
                icon: '✓', bg: '#e9f3ff', color: '#2057b8', critica: false,
                title: 'Sistema estable',
                sub: 'Sin alertas pendientes este mes',
                status: 'Al día', statusClass: 'kair-status-pill--ok'
            });
        }

        // Las críticas van primero: el radar muestra 3, así que el orden decide
        // cuál se ve. Antes el orden era el de escritura y una crítica podía
        // quedar fuera de la pantalla.
        tareas.sort(function (a, b) { return (b.critica ? 1 : 0) - (a.critica ? 1 : 0); });

        var html = '';
        var LIMITE = 3;
        for (var i = 0; i < tareas.length && i < LIMITE; i++) {
            var t = tareas[i];
            html += ''
                + '<div class="kair-task">'
                + '  <div class="kair-task-icon" style="background:' + t.bg + ';color:' + t.color + '">' + t.icon + '</div>'
                + '  <div>'
                + '    <strong>' + t.title + '</strong>'
                + '    <small>' + t.sub + '</small>'
                + '  </div>'
                + '  <span class="kair-status-pill ' + t.statusClass + '">' + t.status + '</span>'
                + '</div>';
        }
        // Si hay más de las que caben, se avisa en vez de cortar en silencio.
        if (tareas.length > LIMITE) {
            var restan = tareas.length - LIMITE;
            html += '<div class="kair-task" style="justify-content:center">'
                + '  <small>' + restan + ' pendiente(s) más en el panel de Inicio</small>' +
                '</div>';
        }
        return html;
    }

    renderChartPlan(data) {
        var el = document.getElementById('kair-chart-plan');
        if (!el) return;

        // 📦758 · Barras HTML (no SVG). El `<svg>` con `preserveAspectRatio="none"` dentro
        // de una caja de alto fijo se estiraba sin conservar proporción: el texto se
        // deformaba y se montaba sobre las otras etiquetas ("36%" encima de "ejecutadas").
        // Una barra es una caja: con HTML se dibuja exacta, nunca deformada, y el alto
        // lo pone el contenido (jamás se sale de la tarjeta).
        var pct = Number(data.porcentajeAvanceCeldas) || 0;
        if (!isFinite(pct)) pct = 0;
        var ejecutadas = Number(data.celdasEjecutadas) || 0;
        var pendientes = Number(data.celdasPendientes) || 0;
        var total = Number(data.celdasProgramadas) || 0;
        var pctClamped = Math.max(0, Math.min(100, pct));

        function _n(v) { return String(Math.round(Number(v) || 0)); }
        function _bar(label, pctVal, valueText) {
            var w = Math.max(0, Math.min(100, Number(pctVal) || 0));
            return '<div class="kair-bar-chart__row">'
                + '<span class="kair-bar-chart__label">' + label + '</span>'
                + '<span class="kair-bar-chart__track"><i class="kair-bar-chart__fill" style="width:' + w.toFixed(1) + '%"></i></span>'
                + '<span class="kair-bar-chart__value">' + valueText + '</span>'
                + '</div>';
        }

        el.innerHTML = ''
            + '<div class="kair-bar-chart">'
            + '  <div class="kair-bar-chart__head">'
            + '    <span class="kair-bar-chart__title">Progreso anual del Plan de Trabajo SST</span>'
            + '    <span class="kair-bar-chart__big">' + _n(pct) + '%</span>'
            + '  </div>'
            + _bar('Avance ejecutado', pctClamped, _n(ejecutadas) + ' <small>/ ' + _n(total) + '</small>')
            + _bar('Pendiente por ejecutar', 100 - pctClamped, _n(pendientes) + ' <small>celdas</small>')
            + '  <div class="kair-bar-chart__foot">'
            + '    <span><strong>' + _n(ejecutadas) + '</strong> ejecutadas</span>'
            + '    <span><strong>' + _n(pendientes) + '</strong> pendientes</span>'
            + '    <span><strong>' + _n(total) + '</strong> totales</span>'
            + '  </div>'
            + '</div>';
    }

    renderSubmodulesGrid() {
        var grid = document.getElementById('kair-submodules-grid');
        if (!grid) return;
        // 📦754 · Mostrar TODOS los submódulos del módulo (no solo los primeros N).
        // El grid CSS responsivo (auto-fill + minmax) se ajusta solo.
        var items = this.submodules || [];
        var html = '';
        for (var i = 0; i < items.length; i++) {
            var name = items[i];
            var m = name.match(/^(\d+\.\d+\.\d+)/);
            var codeStr = m ? m[1] : String(i + 1);
            var cleanName = name.replace(/^\d+\.\d+\.\d+\s*/, '');
            html += ''
                + '<div class="kair-module" data-submodule="' + name + '">'
                + '  <span class="kair-module-n">' + codeStr + '</span>'
                + '  <strong>' + cleanName + '</strong>'
                + '  <small>Gestión y control</small>'
                + '  <span class="kair-module-arrow">→</span>'
                + '</div>';
        }
        grid.innerHTML = html;
        var els = grid.querySelectorAll('.kair-module');
        var self = this;
        for (var j = 0; j < els.length; j++) {
            (function (el) {
                el.onclick = function () { self.handleSubmoduleClick(el.dataset.submodule); };
            })(els[j]);
        }
    }

    createWidgetGestionCambioPipeline(data) {
        const widget = document.createElement('div');
        widget.className = 'widget k-budget-card';
        widget.style.cursor = 'pointer';
        widget.title = 'Ver Gestión del Cambio';

        const p = data.pipeline || { solicitud: 0, evaluacion: 0, aprobado: 0, ejecucion: 0, cerrado: 0 };
        const total = data.total || 0;
        const cerrados = p.cerrado || 0;
        const activos = total - cerrados;
        const pctCerrado = total > 0 ? Math.round((cerrados / total) * 100) : 0;

        // Color del bar y badge: success si hay muchos cerrados, warning si pocos
        const colorVar = pctCerrado >= 80 ? 'var(--k-success)'
                      : pctCerrado >= 50 ? 'var(--k-warning)'
                      : 'var(--k-danger)';
        const badgeCls = total === 0 ? 'bg-secondary'
                       : activos === 0 ? 'bg-success'
                       : 'bg-warning';

        const descripcion = total === 0
            ? 'Sin cambios registrados'
            : `${activos} activo${activos === 1 ? '' : 's'} en pipeline`;

        widget.innerHTML = `
            <div class="kb-header">
                <span class="kb-title">Gestión del Cambio</span>
                <span class="kb-badge ${badgeCls}">${total}</span>
            </div>
            <div class="kb-amount" style="font-size: 1.4rem;">${activos} / ${total}</div>
            <div class="kb-description">${descripcion}</div>
            <div class="kb-progress-track">
                <div class="kb-progress-bar" style="width: 0%; background-color: ${colorVar};">
                    <div class="kb-shimmer"></div>
                </div>
            </div>
            <div class="kb-footer">
                <div>
                    <div class="kb-label">Activos</div>
                    <div class="kb-value kb-exec" style="color: var(--k-success);">${activos}</div>
                </div>
                <div style="text-align: right;">
                    <div class="kb-label">Cerrados</div>
                    <div class="kb-value kb-rem" style="color: var(--k-text-muted);">${cerrados}</div>
                </div>
            </div>
        `;

        // Animar la barra después de mount
        setTimeout(() => {
            const bar = widget.querySelector('.kb-progress-bar');
            if (bar) bar.style.width = `${pctCerrado}%`;
        }, 100);

        widget.addEventListener('click', () => {
            if (typeof showSubmoduleContent === 'function') {
                showSubmoduleContent(this.container, this.moduleName, '2.11.1 Gestión del Cambio');
            }
        });

        return widget;
    }

    /**
     * 📦XXX — Widget de Cambios Pendientes por Antigüedad (2.11.1).
     * Esquema: misma estructura que los otros widgets del home (k-budget-card):
     *   header (title + badge) → amount (big number) → description → progress bar
     *   → 2 stats al fondo (Recientes | Críticos).
     * Click → ir al módulo 2.11.1.
     *
     * @param {Object} data - { aging: {'0_15', '16_30', '31_60', '60_plus'}, pending, disponible }
     */
    createWidgetGestionCambioAging(data) {
        const widget = document.createElement('div');
        widget.className = 'widget k-budget-card';
        widget.style.cursor = 'pointer';
        widget.title = 'Ver Gestión del Cambio';

        const a = data.aging || { '0_15': 0, '16_30': 0, '31_60': 0, '60_plus': 0 };
        const pending = data.pending || 0;
        const recientes = a['0_15'] || 0;
        const criticos = a['60_plus'] || 0;
        const pctCriticos = pending > 0 ? Math.round((criticos / pending) * 100) : 0;

        // Color del bar: rojo si hay críticos, amarillo si hayViejos, verde si solo recientes
        const hayViejos = (a['16_30'] || 0) + (a['31_60'] || 0) > 0;
        const colorVar = criticos > 0 ? 'var(--k-danger)'
                      : hayViejos  ? 'var(--k-warning)'
                      : 'var(--k-success)';
        const badgeCls = pending === 0 ? 'bg-secondary'
                       : criticos > 0 ? 'bg-danger'
                       : 'bg-warning';

        const descripcion = pending === 0
            ? 'Sin cambios pendientes'
            : criticos > 0
                ? `${criticos} con más de 60 días`
                : hayViejos
                    ? 'Hay cambios con más de 15 días'
                    : 'Todos dentro de los primeros 15 días';

        widget.innerHTML = `
            <div class="kb-header">
                <span class="kb-title">Cambios Pendientes</span>
                <span class="kb-badge ${badgeCls}">${pending}</span>
            </div>
            <div class="kb-amount" style="font-size: 1.4rem;">${recientes} / ${pending}</div>
            <div class="kb-description">${descripcion}</div>
            <div class="kb-progress-track">
                <div class="kb-progress-bar" style="width: 0%; background-color: ${colorVar};">
                    <div class="kb-shimmer"></div>
                </div>
            </div>
            <div class="kb-footer">
                <div>
                    <div class="kb-label">Recientes</div>
                    <div class="kb-value kb-exec" style="color: var(--k-success);">${recientes}</div>
                </div>
                <div style="text-align: right;">
                    <div class="kb-label">Críticos</div>
                    <div class="kb-value" style="color: var(--k-danger);">${criticos}</div>
                </div>
            </div>
        `;

        // Animar la barra después de mount
        setTimeout(() => {
            const bar = widget.querySelector('.kb-progress-bar');
            if (bar) bar.style.width = `${pctCriticos}%`;
        }, 100);

        widget.addEventListener('click', () => {
            if (typeof showSubmoduleContent === 'function') {
                showSubmoduleContent(this.container, this.moduleName, '2.11.1 Gestión del Cambio');
            }
        });

        return widget;
    }

    createWidget(title, value, description) {
        const widget = document.createElement('div');
        widget.className = 'widget k-budget-card';
        widget.innerHTML = `
            <div class="kb-header">
                <span class="kb-title">${title}</span>
            </div>
            <div class="kb-amount">${value}</div>
            <div class="kb-description">${description}</div>
        `;
        return widget;
    }

    // Nuevo método para crear widget de Plan de Trabajo (estilo K+AIR Budget Card)
    createPlanTrabajoWidget(stats) {
        const currentYear = new Date().getFullYear();

        // 📦698 · FIX: usar conteos por CELDAS (consistente con el dashboard)
        //   Programadas = celdas con C o P
        //   Realizadas = celdas con C
        //   Pendientes = celdas con P
        const percentage = stats.porcentajeAvanceCeldas || 0;
        const executed = stats.celdasEjecutadas || 0;
        const pending = stats.celdasPendientes || 0;
        const total = stats.celdasProgramadas || 0;

        // Determinar color (semáforo)
        let colorVar = 'var(--k-success)';
        let colorClass = 'bg-success';
        if (percentage < 50) {
            colorVar = 'var(--k-danger)';
            colorClass = 'bg-danger';
        } else if (percentage < 80) {
            colorVar = 'var(--k-warning)';
            colorClass = 'bg-warning';
        }

        const w = document.createElement('div');
        w.className = 'widget k-budget-card';

        w.innerHTML = `
            <div class="kb-header">
                <span class="kb-title">Plan de Trabajo</span>
                <span class="kb-badge ${colorClass}">${percentage}%</span>
            </div>

            <div class="kb-amount" style="font-size: 1.4rem;">
                ${executed} / ${total}
            </div>
            <div class="kb-description">Celdas del plan anual ejecutadas</div>

            <div class="kb-progress-track">
                <div class="kb-progress-bar" style="width: 0%; background-color: ${colorVar};">
                    <div class="kb-shimmer"></div>
                </div>
            </div>

            <div class="kb-footer">
                <div>
                    <div class="kb-label">Ejecutadas</div>
                    <div class="kb-value kb-exec" style="color: var(--k-success);">${executed}</div>
                </div>
                <div style="text-align: right;">
                    <div class="kb-label">Pendientes</div>
                    <div class="kb-value kb-rem" style="color: var(--k-text-muted);">${pending}</div>
                </div>
            </div>
        `;

        // Animación de barra (después de insertar en DOM)
        setTimeout(() => {
            const bar = w.querySelector('.kb-progress-bar');
            if (bar) {
                bar.style.width = `${percentage}%`;
            }
        }, 100);

        return w;
    }

    // Widget de Archivo y Retención Documental (estilo K+AIR Budget Card)
    createArchivoRetencionWidget(stats) {
        // Determinar color (semáforo por vigencia)
        let colorVar = 'var(--k-success)';
        let colorClass = 'bg-success';
        if (stats.porcentajeVigencia < 50) {
            colorVar = 'var(--k-danger)';
            colorClass = 'bg-danger';
        } else if (stats.porcentajeVigencia < 80) {
            colorVar = 'var(--k-warning)';
            colorClass = 'bg-warning';
        }

        const w = document.createElement('div');
        w.className = 'widget k-budget-card';

        w.innerHTML = `
            <div class="kb-header">
                <span class="kb-title">Gestión Documental</span>
                <span class="kb-badge ${colorClass}">${stats.porcentajeVigencia}%</span>
            </div>

            <div class="kb-amount" style="font-size: 1.4rem;">
                ${stats.vigentes} / ${stats.total}
            </div>
            <div class="kb-description">Documentos con vigencia verificada</div>

            <div class="kb-progress-track">
                <div class="kb-progress-bar" style="width: 0%; background-color: ${colorVar};">
                    <div class="kb-shimmer"></div>
                </div>
            </div>

            <div class="kb-footer">
                <div>
                    <div class="kb-label">Vigentes</div>
                    <div class="kb-value" style="color: var(--k-success);">${stats.vigentes}</div>
                </div>
                <div style="text-align: right;">
                    <div class="kb-label">Obsoletos</div>
                    <div class="kb-value" style="color: var(--k-text-muted);">${stats.obsoletos}</div>
                </div>
            </div>
        `;

        // Animación de barra
        setTimeout(() => {
            const bar = w.querySelector('.kb-progress-bar');
            if (bar) {
                bar.style.width = `${stats.porcentajeVigencia}%`;
            }
        }, 100);

        return w;
    }

    /**
     * Abre el dashboard de Archivo y Retención Documental
     */
    async openArchivoRetencionDashboard() {
        // Buscar el contenedor principal del módulo en el DOM
        const mainContent = document.querySelector('.module-content, .submodule-content, #module-home-page');
        if (!mainContent) {
            console.error('[AR] No se encontró contenedor para el dashboard');
            return;
        }

        // Limpiar y cargar directamente el componente de archivo retención
        // que luego abrirá el dashboard
        if (window.ArchivoRetencionComponent && window.archivoRetencionInstance) {
            window.archivoRetencionInstance.openDashboard();
        } else {
            // Si no hay instancia, crear una nueva
            const tempContainer = document.createElement('div');
            tempContainer.style.cssText = 'width:100%;height:100%;';

            // Reemplazar el contenido actual del panel
            const parent = mainContent.closest('.content-area, .main-content') || mainContent;
            parent.innerHTML = '';
            parent.appendChild(tempContainer);

            const comp = new window.ArchivoRetencionComponent(
                tempContainer,
                this.currentCompany,
                'Gestión Integral',
                '2.5.1 Archivo y retención documental del SG-SST',
                () => this.container.dispatchEvent(new CustomEvent('back-to-module'))
            );
            window.archivoRetencionInstance = comp;
            comp.render();

            // Abrir dashboard después de que el iframe esté listo
            setTimeout(() => comp.openDashboard(), 300);
        }
    }

    /**
     * Crea widget de Evaluación Inicial del SG-SST (estilo K+AIR Metric Card)
     * @param {Object} stats - Estadísticas completas: { combinado, ministerio, arl }
     */
    createEvaluacionInicialWidget(stats) {
        console.log('[EvaluacionWidget] Datos recibidos:', stats);
        
        // Estado del filtro (por defecto 'combinado')
        if (!this.evaluacionFilter) {
            this.evaluacionFilter = 'combinado';
        }

        // Obtener datos según el filtro activo
        const data = stats[this.evaluacionFilter] || stats.combinado || {
            disponible: false,
            cumplimiento: 0,
            hallazgosCriticos: 0,
            totalHallazgos: 0
        };

        console.log('[EvaluacionWidget] Filtro:', this.evaluacionFilter, 'Datos a mostrar:', data);

        const cumplimiento = data.cumplimiento || 0;
        const hallazgosCriticos = data.hallazgosCriticos || 0;
        const totalHallazgos = data.totalHallazgos || 0;

        // Determinar color según cumplimiento
        let colorVar = 'var(--k-danger)';
        let colorClass = 'bg-danger';

        if (cumplimiento >= 80) {
            colorVar = 'var(--k-success)';
            colorClass = 'bg-success';
        } else if (cumplimiento >= 50) {
            colorVar = 'var(--k-warning)';
            colorClass = 'bg-warning';
        }

        const w = document.createElement('div');
        w.className = 'widget k-budget-card';
        w.id = 'evaluacion-inicial-widget';

        w.innerHTML = `
            <div class="kb-header">
                <span class="kb-title">Evaluación Inicial</span>
                <span class="kb-badge ${colorClass}">${cumplimiento}%</span>
            </div>

            <div class="ausentismo-toggles">
                <button class="ausentismo-toggle ${this.evaluacionFilter === 'combinado' ? 'active' : ''}" 
                        onclick="window.currentGestionIntegralHome.updateEvaluacionFilter('combinado')">
                    Todo
                </button>
                <button class="ausentismo-toggle ${this.evaluacionFilter === 'ministerio' ? 'active' : ''}" 
                        onclick="window.currentGestionIntegralHome.updateEvaluacionFilter('ministerio')">
                    🏛️ Min
                </button>
                <button class="ausentismo-toggle ${this.evaluacionFilter === 'arl' ? 'active' : ''}" 
                        onclick="window.currentGestionIntegralHome.updateEvaluacionFilter('arl')">
                    🛡️ ARL
                </button>
            </div>

            <div class="kb-amount" style="font-size: 1.4rem; margin-top: 12px;">
            </div>
            <div class="kb-description">Cumplimiento de estándares del SG-SST</div>

            <div class="kb-progress-track">
                <div class="kb-progress-bar" style="width: 0%; background-color: ${colorVar};">
                    <div class="kb-shimmer"></div>
                </div>
            </div>

            <div class="kb-footer">
                <div>
                    <div class="kb-label">No Cumple</div>
                    <div class="kb-value" style="color: var(--k-danger);">${hallazgosCriticos}</div>
                </div>
                <div style="text-align: right;">
                    <div class="kb-label">Total Estándares</div>
                    <div class="kb-value">${totalHallazgos}</div>
                </div>
            </div>
        `;

        // Animación de barra
        setTimeout(() => {
            const bar = w.querySelector('.kb-progress-bar');
            if (bar) {
                bar.style.width = `${cumplimiento}%`;
            }
        }, 100);

        return w;
    }

    /**
     * Actualiza el filtro de Evaluación Inicial y re-renderiza el widget
     */
    updateEvaluacionFilter(newFilter) {
        console.log('[GestionIntegralHome] Actualizando filtro Evaluación Inicial:', newFilter);
        this.evaluacionFilter = newFilter;
        
        // Re-renderizar el área principal con los nuevos datos
        const container = document.querySelector('.gestion-integral-home .widgets-container');
        if (container && this.gestionIntegralStats) {
            // Eliminar widget actual
            const oldWidget = document.getElementById('evaluacion-inicial-widget');
            if (oldWidget) {
                oldWidget.remove();
            }
            
            // Crear nuevo widget con el filtro actualizado
            const evaluacionStats = this.gestionIntegralStats.evaluacion_inicial || {};
            const newWidget = this.createEvaluacionInicialWidget(evaluacionStats);
            
            // Insertar después del widget de Evaluación Inicial original (o al final)
            const evalWidget = document.getElementById('evaluacion-inicial-widget');
            if (evalWidget && evalWidget.parentElement === container) {
                // Re-insertar en la misma posición que el widget original
                container.insertBefore(newWidget, evalWidget.nextSibling);
            } else {
                // Fallback: insertar después del 3er widget (Plan de Trabajo)
                const planTrabajoWidget = container.children[2];
                if (planTrabajoWidget) {
                    container.insertBefore(newWidget, planTrabajoWidget.nextSibling);
                } else {
                    container.appendChild(newWidget);
                }
            }
        }
    }

    /**
     * Crea la gráfica de dona para el Avance del Plan Anual
     */
    createAnnualPlanChart(stats) {
        const currentYear = new Date().getFullYear();
        const currentMonth = new Date().getMonth() + 1;

        // 📦698 · FIX: usar conteos por CELDAS (consistente con el dashboard).
        //   Programadas = celdas con C o P
        //   Realizadas = celdas con C
        //   Pendientes = celdas con P
        //   Vencidas = celdas con P en mes anterior al vigente
        const percentage = stats.porcentajeAvanceCeldas || 0;
        const executed = stats.celdasEjecutadas || 0;
        const pending = stats.celdasPendientes || 0;
        const total = stats.celdasProgramadas || 0;
        const overdue = stats.celdasVencidas || 0;

        // Determinar estado y colores
        let statusClass = 'chart-badge-success';
        let statusText = 'En buen camino';
        let progressColor = 'var(--k-success)';

        const expectedProgress = Math.round((currentMonth / 12) * 100);

        if (percentage < 50) {
            statusClass = 'chart-badge-danger';
            statusText = 'Requiere atención urgente';
            progressColor = 'var(--k-danger)';
        } else if (percentage < expectedProgress) {
            statusClass = 'chart-badge-warning';
            statusText = 'Progreso moderado';
            progressColor = 'var(--k-warning)';
        }

        // Store metadata for fullscreen/windowed text switching
        this._chartMeta = {
            currentYear,
            lastUpdatedText: this.getLastUpdatedText(stats.ultimoMesRegistrado),
            statusText,
            statusClass,
            percentage,
            expectedProgress
        };
        
        // SVG Parameters
        const size = 160;
        const strokeWidth = 18;
        const radius = (size - strokeWidth) / 2;
        const circumference = 2 * Math.PI * radius;
        const offset = circumference - (percentage / 100) * circumference;
        
        const container = document.createElement('div');
        container.className = 'chart-container';
        
        container.innerHTML = `
            <div class="chart-header">
                <div>
                    <h3 class="chart-title" id="chart-title">Avance del Plan Anual SST</h3>
                    <p class="chart-subtitle" id="chart-subtitle">Plan de Trabajo • Actualizado ${this.getLastUpdatedText(stats.ultimoMesRegistrado)}</p>
                </div>
                <div class="chart-badge ${statusClass}" id="chart-badge">
                    <i class="bi bi-${percentage >= expectedProgress ? 'check-circle-fill' : 'exclamation-triangle-fill'}"></i>
                    ${statusText}
                </div>
            </div>
            
            <div class="chart-content" id="plan-chart-content">
                <div class="donut-chart-wrapper">
                    <svg class="donut-chart-svg" viewBox="0 0 ${size} ${size}">
                        <circle 
                            class="donut-segment donut-segment-bg"
                            cx="${size/2}" 
                            cy="${size/2}" 
                            r="${radius}"
                            stroke-width="${strokeWidth}"
                        />
                        <circle 
                            class="donut-segment donut-segment-progress"
                            id="donut-progress"
                            cx="${size/2}" 
                            cy="${size/2}" 
                            r="${radius}"
                            stroke-width="${strokeWidth}"
                            stroke="${progressColor}"
                            stroke-dasharray="${circumference}"
                            stroke-dashoffset="${circumference}"
                        />
                    </svg>
                    <div class="donut-center-text">
                        <div class="donut-percentage" id="donut-percentage">0%</div>
                        <div class="donut-label">Avance</div>
                    </div>
                </div>
                
                <div class="chart-legend">
                    <div class="legend-item">
                        <div class="legend-dot" style="background: var(--k-success);"></div>
                        <div class="legend-info">
                            <div class="legend-title" id="legend-title-1">Cel. Ejecutadas</div>
                            <div class="legend-description">Marcadas con C (cumplidas)</div>
                        </div>
                        <div class="legend-value" style="color: var(--k-success);">${executed}</div>
                    </div>

                    <div class="legend-item">
                        <div class="legend-dot" style="background: var(--k-warning);"></div>
                        <div class="legend-info">
                            <div class="legend-title" id="legend-title-2">Cel. Pendientes</div>
                            <div class="legend-description">Marcadas con P (en proceso)</div>
                        </div>
                        <div class="legend-value" style="color: var(--k-warning);">${pending}</div>
                    </div>

                    <div class="legend-item">
                        <div class="legend-dot" style="background: var(--k-danger);"></div>
                        <div class="legend-info">
                            <div class="legend-title" id="legend-title-3">Cel. Vencidas</div>
                            <div class="legend-description">P en mes anterior al vigente</div>
                        </div>
                        <div class="legend-value" style="color: var(--k-danger);">${overdue}</div>
                    </div>

                    <div class="legend-item">
                        <div class="legend-dot" style="background: var(--k-info);"></div>
                        <div class="legend-info">
                            <div class="legend-title" id="legend-title-4">Total Programadas</div>
                            <div class="legend-description">Celdas con C o P</div>
                        </div>
                        <div class="legend-value">${total}</div>
                    </div>
                </div>
            </div>
        `;

        // Animar después de insertar en DOM
        setTimeout(() => {
            this.animateDonutChart(percentage, offset);
        }, 100);

        return container;
    }

    /**
     * Anima la gráfica de dona
     */
    animateDonutChart(percentage, offset) {
        const progressCircle = document.getElementById('donut-progress');
        const percentageText = document.getElementById('donut-percentage');
        
        if (!progressCircle || !percentageText) return;
        
        setTimeout(() => {
            progressCircle.style.strokeDashoffset = offset;
        }, 100);
        
        this.animateCounter(percentageText, 0, percentage, 1500, '%');
    }

    /**
     * 📦562 — Crea la gráfica de Objetivos SST por principio.
     * Stacked horizontal bar 100% con:
     *   - Labels con nombres reales de los principios (Prevención, etc.)
     *   - Color por rango (verde >=70%, amarillo >=40%, rojo <40%)
     *   - Número grande adentro de cada barra
     *   - Tooltip con X/Y cumplidos + principio
     *   - Tarjeta clickeable → abre el submódulo "2.2.1 Objetivos SST"
     */
    createObjetivosChart(objetivos) {
        const porPrincipio = objetivos.porPrincipio || {
            1: { nombre: 'Prevención', total: 0, cumplidos: 0, porcentaje: 0 },
            2: { nombre: 'Requisitos Legales', total: 0, cumplidos: 0, porcentaje: 0 },
            3: { nombre: 'Satisfacción Cliente', total: 0, cumplidos: 0, porcentaje: 0 },
            4: { nombre: 'Recursos y Mejora', total: 0, cumplidos: 0, porcentaje: 0 }
        };

        const container = document.createElement('div');
        container.className = 'chart-container objetivos-chart-clickable';
        container.style.cursor = 'pointer';
        container.title = 'Click para ver el submódulo de Objetivos SST';

        const statusClass = objetivos.porcentaje >= 70 ? 'chart-badge-success'
            : objetivos.porcentaje >= 40 ? 'chart-badge-warning'
            : 'chart-badge-danger';

        container.innerHTML = `
            <div class="chart-header">
                <div>
                    <h3 class="chart-title" id="obj-chart-title">Objetivos SST</h3>
                    <p class="chart-subtitle" id="obj-chart-subtitle">${objetivos.cumplidos}/${objetivos.total} indicadores cumplen (${objetivos.porcentaje}%)</p>
                </div>
                <div class="chart-badge ${statusClass}" id="obj-chart-badge">
                    <i class="bi bi-${objetivos.porcentaje >= 70 ? 'check-circle-fill' : 'exclamation-triangle-fill'}"></i>
                    ${objetivos.porcentaje}% cumplimiento
                </div>
            </div>
            <div class="objetivos-chart-wrapper">
                <canvas id="objetivosChart"></canvas>
            </div>
        `;

        // 📦562 — Click → abrir el submódulo de Objetivos SST
        container.addEventListener('click', () => {
            if (typeof showSubmoduleContent === 'function') {
                showSubmoduleContent(this.container, this.moduleName, '2.2.1 Objetivos SST');
            }
        });

        // Guardar textos para switching fullscreen
        this._objChartMeta = {
            total: objetivos.total,
            cumplidos: objetivos.cumplidos,
            porcentaje: objetivos.porcentaje
        };

        // Renderizar Chart.js después de insertar en DOM
        setTimeout(() => {
            this._renderObjetivosBarChart(porPrincipio, objetivos);
        }, 100);

        return container;
    }

    /**
     * 📦562 — Renderiza stacked horizontal bar 100% con colores por rango.
     * Sin leyenda (solo 2 series: Cumplidos/Pendientes, autoexplicativo).
     * Plugin custom dibuja el número grande ("5/6 (83%)") adentro de cada barra.
     */
    _renderObjetivosBarChart(porPrincipio, objetivos) {
        if (typeof Chart === 'undefined') return;
        const canvas = document.getElementById('objetivosChart');
        if (!canvas) return;

        const existingChart = Chart.getChart(canvas);
        if (existingChart) existingChart.destroy();

        // Labels: nombre real del principio (Prevención, Requisitos Legales, etc.)
        const labels = [1, 2, 3, 4].map(pid => {
            const p = porPrincipio[pid];
            return (p && p.nombre) ? p.nombre : `Principio ${pid}`;
        });

        // % de cumplimiento por principio (0-100)
        const cumplidosPct = [1, 2, 3, 4].map(pid => {
            const p = porPrincipio[pid];
            if (!p || p.total === 0) return 0;
            return Math.round((p.cumplidos / p.total) * 100);
        });

        // % pendiente = 100 - % cumplido
        const pendientesPct = cumplidosPct.map(pct => 100 - pct);

        // Color por rango: verde >=70, amarillo >=40, rojo <40
        const colorPorRango = (pct) => {
            if (pct >= 70) return 'rgba(40, 167, 69, 0.85)';  // Verde
            if (pct >= 40) return 'rgba(255, 193, 7, 0.85)';   // Amarillo
            return 'rgba(220, 53, 69, 0.85)';                  // Rojo
        };
        const colorsCumplidos = cumplidosPct.map(colorPorRango);

        const datasets = [
            {
                label: 'Cumplidos',
                data: cumplidosPct,
                backgroundColor: colorsCumplidos,
                borderColor: colorsCumplidos.map(c => c.replace('0.85', '1')),
                borderWidth: 1,
                borderRadius: 4,
                barPercentage: 0.7,
                categoryPercentage: 0.8
            },
            {
                label: 'Pendientes',
                data: pendientesPct,
                backgroundColor: 'rgba(200, 200, 200, 0.35)',
                borderColor: 'rgba(200, 200, 200, 0.6)',
                borderWidth: 1,
                borderRadius: 4,
                barPercentage: 0.7,
                categoryPercentage: 0.8
            }
        ];

        // Plugin custom: dibuja el texto "5/6 (83%)" en el centro de la parte verde
        const numberLabelPlugin = {
            id: 'kairNumberLabel',
            afterDatasetsDraw(chart) {
                try {
                    const ctx2 = chart.ctx;
                    const xScale = chart.scales.x;
                    const yScale = chart.scales.y;
                    ctx2.save();
                    ctx2.font = '600 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
                    ctx2.textAlign = 'center';
                    ctx2.textBaseline = 'middle';

                    const meta0 = chart.getDatasetMeta(0); // Cumplidos
                    for (let i = 0; i < meta0.data.length; i++) {
                        const p = porPrincipio[i + 1];
                        if (!p) continue;
                        const pct = cumplidosPct[i];
                        if (pct === 0) continue;
                        const bar = meta0.data[i];
                        // bar.x es el borde derecho de la barra verde
                        const centerX = (bar.x - (xScale.getPixelForValue(0))) / 2 + xScale.getPixelForValue(0);
                        const yPos = bar.y;
                        const text = `${p.cumplidos}/${p.total} (${p.porcentaje}%)`;
                        // Si la barra es muy chica (< 20%), poner texto afuera a la derecha
                        if (pct < 20) {
                            ctx2.fillStyle = '#333';
                            ctx2.textAlign = 'left';
                            ctx2.fillText(text, bar.x + 8, yPos);
                        } else {
                            ctx2.fillStyle = '#fff';
                            ctx2.fillText(text, centerX, yPos);
                        }
                    }
                    ctx2.restore();
                } catch (e) {
                    // No hacer nada si el plugin falla (no es crítico)
                }
            }
        };

        new Chart(canvas, {
            type: 'bar',
            data: { labels, datasets },
            plugins: [numberLabelPlugin],
            options: {
                indexAxis: 'y',
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    x: {
                        stacked: true,
                        beginAtZero: true,
                        max: 100,
                        ticks: {
                            stepSize: 25,
                            font: { size: 11 },
                            callback: (v) => v + '%'
                        },
                        grid: { color: 'rgba(0,0,0,0.05)' },
                        title: { display: true, text: '% Cumplimiento', font: { size: 10 } }
                    },
                    y: {
                        stacked: true,
                        ticks: { font: { size: 12, weight: '500' } },
                        grid: { display: false }
                    }
                },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: 'rgba(0,0,0,0.85)',
                        padding: 12,
                        cornerRadius: 6,
                        titleFont: { size: 13, weight: '600' },
                        bodyFont: { size: 12 },
                        callbacks: {
                            title: (items) => {
                                const pid = items[0].dataIndex + 1;
                                const p = porPrincipio[pid];
                                return p.nombre || `Principio ${pid}`;
                            },
                            label: (ctx) => {
                                const pid = ctx.dataIndex + 1;
                                const p = porPrincipio[pid];
                                if (ctx.dataset.label === 'Cumplidos') {
                                    return ` ${p.cumplidos} de ${p.total} indicadores cumplen (${p.porcentaje}%)`;
                                }
                                return ` ${p.total - p.cumplidos} pendientes (${100 - p.porcentaje}%)`;
                            }
                        }
                    }
                }
            }
        });
    }

    /**
     * Actualiza textos del chart según modo ventana/pantalla completa
     */
    updateChartTexts(isFullscreen) {
        const meta = this._chartMeta;
        if (!meta) return;

        // Toggle layout fullscreen en el chart de plan de trabajo
        const chartContent = document.getElementById('plan-chart-content');
        if (chartContent) {
            chartContent.classList.toggle('chart-fullscreen', isFullscreen);
        }

        const title = document.getElementById('chart-title');
        const subtitle = document.getElementById('chart-subtitle');
        const badge = document.getElementById('chart-badge');
        const legend1 = document.getElementById('legend-title-1');
        const legend2 = document.getElementById('legend-title-2');
        const legend3 = document.getElementById('legend-title-3');

        if (title) {
            title.textContent = isFullscreen
                ? 'Avance del Plan Anual SST'
                : 'Plan Anual SST';
        }

        if (subtitle) {
            subtitle.textContent = isFullscreen
                ? `Plan de Trabajo • Actualizado ${meta.lastUpdatedText}`
                : `Plan • ${meta.lastUpdatedText}`;
        }

        if (badge) {
            const statusMap = {
                'Requiere atención urgente': { full: 'Requiere atención urgente', short: 'Atención urgente' },
                'Progreso moderado': { full: 'Progreso moderado', short: 'Moderado' },
                'En buen camino': { full: 'En buen camino', short: 'En buen camino' }
            };
            const mapped = statusMap[meta.statusText];
            if (mapped) {
                const icon = meta.percentage >= meta.expectedProgress
                    ? 'check-circle-fill'
                    : 'exclamation-triangle-fill';
                badge.innerHTML = `<i class="bi bi-${icon}"></i> ${isFullscreen ? mapped.full : mapped.short}`;
            }
        }

        if (legend1) legend1.textContent = isFullscreen ? 'Actividades Ejecutadas' : 'Act. Ejec.';
        if (legend2) legend2.textContent = isFullscreen ? 'Actividades Pendientes' : 'Act. Pend.';
        if (legend3) legend3.textContent = isFullscreen ? 'Total Programadas' : 'Total Prog.';

        this._logChartDiagnostics(`updateChartTexts(isFullscreen=${isFullscreen})`);
    }

    /**
     * Diagnóstico visual: mide dimensiones, posición y proporciones del donut vs tarjetas
     */
    _logChartDiagnostics(context) {
        const chartContent = document.getElementById('plan-chart-content');
        if (!chartContent) { console.log(`[CHART-DIAG] ${context} — chart-content NOT FOUND`); return; }

        const cc = chartContent.getBoundingClientRect();
        const donut = chartContent.querySelector('.donut-chart-wrapper');
        const legend = chartContent.querySelector('.chart-legend');
        const svg = chartContent.querySelector('.donut-chart-svg');
        const container = chartContent.closest('.chart-container');

        const d = donut?.getBoundingClientRect();
        const l = legend?.getBoundingClientRect();
        const c = container?.getBoundingClientRect();

        console.log(`[CHART-DIAG] ═══ ${context} ═══`);
        console.log(`[CHART-DIAG] State: classList = "${chartContent.className}"`);
        console.log(`[CHART-DIAG] Window: ${Math.round(window.innerWidth)}×${Math.round(window.innerHeight)}`);
        console.log(`[CHART-DIAG] Container (.chart-container): ${c ? Math.round(c.width)+'×'+Math.round(c.height) : 'N/A'}`);
        console.log(`[CHART-DIAG] Flex row (.chart-content): ${Math.round(cc.width)}×${Math.round(cc.height)}`);
        console.log(`[CHART-DIAG] Donut: ${d ? Math.round(d.width)+'×'+Math.round(d.height) : 'N/A'} → ${d ? Math.round(d.width/cc.width*100)+'%' : 'N/A'} del flex`);
        console.log(`[CHART-DIAG] Legend: ${l ? Math.round(l.width)+'×'+Math.round(l.height) : 'N/A'} → ${l ? Math.round(l.width/cc.width*100)+'%' : 'N/A'} del flex`);
        console.log(`[CHART-DIAG] SVG size: ${svg ? getComputedStyle(svg).width : 'N/A'}`);
        console.log(`[CHART-DIAG] Gap: ${getComputedStyle(chartContent).gap}`);

        const items = chartContent.querySelectorAll('.legend-item');
        items.forEach((item, i) => {
            const r = item.getBoundingClientRect();
            console.log(`[CHART-DIAG]   Card ${i+1}: ${Math.round(r.width)}×${Math.round(r.height)}`);
        });
        console.log(`[CHART-DIAG] ══════════════════════`);
    }

    /**
     * Anima un contador numérico
     */
    animateCounter(element, start, end, duration, suffix = '') {
        const startTime = performance.now();
        const diff = end - start;
        
        const step = (currentTime) => {
            const elapsed = currentTime - startTime;
            const progress = Math.min(elapsed / duration, 1);
            
            const easeOut = 1 - Math.pow(1 - progress, 3);
            const current = Math.round(start + diff * easeOut);
            
            element.textContent = current + suffix;
            
            if (progress < 1) {
                requestAnimationFrame(step);
            }
        };
        
        requestAnimationFrame(step);
    }

    /**
     * Obtiene texto legible para el último mes registrado
     */
    getLastUpdatedText(lastMonth) {
        if (!lastMonth) {
            return 'recientemente';
        }
        
        const months = [
            'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
            'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
        ];
        
        return `en ${months[lastMonth - 1] || 'el último mes'}`;
    }

    /**
     * Obtiene meses restantes del año
     */
    getMonthsRemaining() {
        const currentMonth = new Date().getMonth() + 1;
        return Math.max(0, 12 - currentMonth);
    }

    renderSubmoduleItem(name) {
        // Generar datos simulados para el submódulo
        const lastAccess = this.getRandomLastAccess();
        const timeSpent = this.getRandomTimeSpent();

        const submoduleItem = document.createElement('div');
        submoduleItem.className = 'submodule-item';

        const submoduleInfo = document.createElement('div');
        submoduleInfo.className = 'submodule-info';

        const submoduleName = document.createElement('div');
        submoduleName.className = 'submodule-name';
        submoduleName.textContent = name;
        submoduleInfo.appendChild(submoduleName);

        const submoduleMeta = document.createElement('div');
        submoduleMeta.className = 'submodule-meta';
        submoduleMeta.textContent = `Último acceso: ${lastAccess} | Tiempo: ${timeSpent}`;
        submoduleInfo.appendChild(submoduleMeta);

        const button = document.createElement('button');
        button.className = 'btn btn-primary btn-ingresar';
        button.textContent = 'Ingresar';
        button.addEventListener('click', () => {
            showSubmoduleContent(document.querySelector('.main-canvas'), this.moduleName, name);
        });

        submoduleItem.appendChild(submoduleInfo);
        submoduleItem.appendChild(button);
        
        return submoduleItem;
    }
    
    getRandomLastAccess() {
        const days = ['Hace 1 día', 'Hace 2 días', 'Hace 3 días', 'Hace 1 semana', 'Hace 2 semanas'];
        return days[Math.floor(Math.random() * days.length)];
    }
    
    getRandomTimeSpent() {
        const times = ['5 min', '15 min', '30 min', '1 hora', '2 horas'];
        return times[Math.floor(Math.random() * times.length)];
    }
    
    async renderSidebarPanel(container) {
    }

    handleSubmoduleClick(submoduleName) {
        console.log('Navegando a submódulo:', submoduleName);
        const mainCanvas = document.querySelector('.main-canvas');
        if (mainCanvas && typeof window.showSubmoduleContent === 'function') {
            window.showSubmoduleContent(mainCanvas, this.moduleName, submoduleName);
        } else {
            alert('Navegando a ' + submoduleName);
        }
    }
}

// Hacer la clase disponible globalmente
window.GestionIntegralHome = GestionIntegralHome;