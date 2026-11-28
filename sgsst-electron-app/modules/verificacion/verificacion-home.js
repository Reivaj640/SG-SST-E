// verificacion-home.js - Componente para el home del módulo "Verificación"

class VerificacionHome {

    constructor(container, moduleName, submodules, companyName) {
        this.container = container;
        this.moduleName = moduleName;
        this.submodules = submodules || [];
        // 📦748 · Aceptar currentCompany como parámetro del shell.
        this.currentCompany = companyName || this.getCurrentCompany() || null;
        this.widgets = {};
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

        // 1. Inyectar estilos (mínimo — usa design system compartido)
        this.injectStyles();

        // 2. Layout principal
        const layout = document.createElement('div');
        layout.className = 'k-app-layout';
        layout.style.cssText = 'height: 100%; display: flex; flex-direction: column; min-height: 0;';
        this.container.appendChild(layout);

        // 3. Header minimal
        const header = document.createElement('div');
        header.className = 'kair-page-header';
        header.innerHTML = `
            <div class="kair-breadcrumb">
                Inicio <span>›</span> Verificación
            </div>
            <div class="kair-page-title-block">
                <h1>Verificación del SG-SST</h1>
            </div>
        `;
        layout.appendChild(header);

        // 4. Skeleton mientras cargan stats
        const mainArea = document.createElement('div');
        mainArea.id = 'app-container';
        mainArea.className = 'verificacion-home';
        mainArea.style.cssText = 'flex: 1; min-height: 0; overflow-y: auto; padding: 0 1.5rem 1.5rem; box-sizing: border-box;';
                // 📦756 — Esqueleto del home con las MISMAS clases y espacios que el contenido real
        // (hero + 3 metricas + 2 tarjetas + grilla de submodulos). Antes era
        // KairSkeleton.kpiStrip(N) [+ chartBars], que dibujaba 4 tarjetas genéricas de otra
        // forma/radio/alto: al llegar los datos TODO saltaba de lugar.
        mainArea.innerHTML = KairSkeleton.home({ metrics: 3, rows: 4, modules: 6 });
        layout.appendChild(mainArea);

        // 5. Cargar datos del ciclo activo (IPC real desde RevisionAltaDireccionService)
        await this.loadCicloActivo();

        // 6. Pintar contenido premium (health + content + modules)
        await this.renderMainArea(mainArea);
    }

    /**
     * Carga datos del ciclo activo via IPC (revision-alta-direccion).
     * Guarda `this.cicloActivoProgreso` con % de avance (0-100) para uso en renderMainArea.
     */
    async loadCicloActivo() {
        this.cicloActivoProgreso = 0;
        this.cicloActivoId = null;
        try {
            if (window.RevisionAltaDireccionService && typeof window.RevisionAltaDireccionService.cargarTodo === 'function') {
                const resp = await window.RevisionAltaDireccionService.cargarTodo(this.currentCompany);
                if (resp && resp.success && resp.data && resp.data.cicloActivo) {
                    const ciclo = resp.data.cicloActivo;
                    this.cicloActivoId = ciclo.id || null;
                    if (typeof ciclo.progreso === 'number') {
                        this.cicloActivoProgreso = Math.max(0, Math.min(100, ciclo.progreso));
                    } else if (Array.isArray(ciclo.secciones)) {
                        const total = ciclo.secciones.length || 12;
                        const completas = ciclo.secciones.filter(s => s && (s.completada === true || s.estado === 'completada')).length;
                        this.cicloActivoProgreso = total > 0 ? Math.round((completas / total) * 100) : 0;
                    } else {
                        this.cicloActivoProgreso = (ciclo.estado === 'Cerrada' || ciclo.estado === 'Realizada') ? 100 : 0;
                    }
                }
            }
        } catch (e) {
            console.warn('[VERIFICACION] No se pudo cargar ciclo activo:', e.message);
        }
    }


    injectStyles() {
        /* 📦736 · El diseño base del módulo viene del design system compartido
           (shared/kair-components.css).
           📦1123 · Y de aquí sale SOLO el bloque de la "card dentro de card" de la
           tira del hero: el diseño ya aprobado en Recursos 📦1113, Capacitaciones
           📦1119, Objetivos y Metas 📦1120, Gestión Integral 📦1121 y Evaluación
           Inicial 📦1122. El resto sigue viniendo de los tokens. */
        const styleId = 'k-air-verificacion-styles-v2';
        const oldStyle = document.getElementById(styleId);
        if (oldStyle) oldStyle.remove();

        const style = document.createElement('style');
        style.id = styleId;
        style.textContent = `
            /* =====================================================
               📦1123 · Card KPI v2 — la "card dentro de card" de la
               tira del hero. El mismo diseño del piloto de Recursos
               (📦1113) y de las rondas de Gestión Integral (📦1121) y
               Evaluación Inicial (📦1122): la EXTERNA toma el tono
               suave y envuelve a la INTERNA (clara), que lleva el
               diseño (rótulo, valor + chip, bajada y curva). El pie
               vive en la externa, fuera de la interna.
               Todos los colores salen de tokens: el modo oscuro se
               invierte solo y este módulo NO necesita un bloque de
               tema nuevo.
               ===================================================== */
            .verificacion-home .kair-health .kair-metric-card.kair-metric-card--v2 {
                --kvr-gap: clamp(8px, 0.85vw, 11px);
                --kvr-pad-x: clamp(15px, 1.6vw, 18px);
                padding: var(--kvr-gap) var(--kvr-gap) 0;
                min-height: clamp(200px, 17vw, 224px);
                background: var(--kair-soft);
                border-color: var(--kair-line);
                gap: 0;
                justify-content: flex-start;
            }
            /* 📦1123 · El esqueleto (skeleton) usa la clase REAL .kair-metric-card,
               así que su alto tiene que ser el de la card nueva: si no, al llegar
               los datos TODO salta de lugar. El alto vive en el ámbito del módulo
               (styles.css es de los 7 homes y no se toca). */
            .verificacion-home .kair-health .kair-metric-card {
                min-height: clamp(200px, 17vw, 224px);
            }
            .verificacion-home .kair-health .kair-metric-card--v2 .kair-metric-inner {
                flex: 1 1 auto;
                min-height: 0;
                display: flex;
                flex-direction: column;
                background: var(--kair-card);
                border: 1px solid var(--kair-line);
                border-radius: calc(var(--kair-radius-card) - 6px);
                padding: clamp(14px, 1.5vw, 18px) var(--kvr-pad-x) clamp(12px, 1.3vw, 15px);
            }
            .verificacion-home .kair-health .kair-metric-card--v2 .kair-metric-row {
                display: flex;
                align-items: baseline;
                gap: 8px;
                flex-wrap: wrap;
                margin-top: clamp(9px, 1.2vw, 14px);
            }
            .verificacion-home .kair-health .kair-metric-card--v2 .kair-metric-value { margin-top: 0; }
            .verificacion-home .kair-health .kair-metric-card--v2 .kair-metric-desc { margin: 4px 0 0; }
            .verificacion-home .kair-health .kair-metric-card--v2 .kair-metric-unit {
                font: 600 clamp(13px, 1.2vw, 16px) var(--kair-font-ui);
                color: var(--kair-muted);
                margin-left: 2px;
            }
            .verificacion-home .kair-health .kair-metric-badge {
                font: 700 11px/1 var(--kair-font-ui);
                letter-spacing: 0.2px;
                padding: 4px 8px;
                border-radius: var(--kair-radius-pill);
                background: var(--kair-green-soft);
                color: var(--kair-green-text);
                white-space: nowrap;
            }
            .verificacion-home .kair-health .kair-metric-badge--warning {
                background: var(--kair-amber-soft);
                color: var(--kair-amber-text);
            }
            .verificacion-home .kair-health .kair-metric-badge--danger {
                background: var(--kair-red-soft);
                color: var(--kair-red-text);
            }
            .verificacion-home .kair-health .kair-metric-badge--slate {
                background: var(--kair-slate-soft);
                color: var(--kair-slate);
            }
            /* La curva se pega al fondo de la card interna (margin-top:auto): las
               3 cards alinean su curva abajo, como en la referencia. */
            .verificacion-home .kair-health .kair-metric-card--v2 .kair-spark {
                margin-top: auto;
                padding-top: 12px;
                color: var(--kair-mint);
            }
            .verificacion-home .kair-health .kair-metric-card--v2 .kair-spark--warning { color: var(--kair-amber); }
            .verificacion-home .kair-health .kair-metric-card--v2 .kair-spark--danger { color: var(--kair-red); }
            .verificacion-home .kair-health .kair-metric-card--v2 .kair-spark--slate { color: var(--kair-slate); }
            .verificacion-home .kair-health .kair-spark__svg {
                display: block;
                width: 100%;
                height: auto;
                overflow: visible;
            }
            .verificacion-home .kair-health .kair-metric-foot {
                margin: 0 calc(var(--kvr-gap) * -1);
                padding: 11px calc(var(--kvr-gap) + var(--kvr-pad-x)) 13px;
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
            .verificacion-home .kair-health .kair-metric-foot:hover { color: var(--kair-blue); }
            .verificacion-home .kair-health .kair-metric-foot__arrow { transition: transform var(--kair-transition); }
            .verificacion-home .kair-health .kair-metric-foot:hover .kair-metric-foot__arrow { transform: translateX(3px); }
            .verificacion-home .kair-health .kair-metric-foot:focus-visible {
                outline: 2px solid var(--kair-blue);
                outline-offset: -2px;
            }
            /* 📦1123 · El destello del pie al llegar al detalle. Es SUYO: las clases
               .gi-kpi-flash y .ev-kpi-flash viven en otros módulos que este no carga. */
            .verificacion-home .kair-card.ver-kpi-flash { animation: ver-kpi-flash 1.4s ease-out; }
            @keyframes ver-kpi-flash {
                0% { box-shadow: 0 0 0 3px var(--kair-blue-soft); }
                100% { box-shadow: 0 0 0 3px transparent; }
            }
        `;
        document.head.appendChild(style);
    }


    /**
     * Construye hero + 3 metric cards + chart SVG + radar + grid de submódulos.
     * Patrón premium K+AIR (igual que Recursos, Gestión Integral, Salud, Peligros, Amenazas).
     */
    async renderMainArea(container) {
        container.innerHTML = '';

        // Stats base de los 4 submódulos (hardcoded en legacy; ahora derivados)
        const submStats = [
            { code: '6.1.1', name: 'Definición de Indicadores', total: 18, completados: 14, pendientes: 4 },
            { code: '6.1.2', name: 'Auditoría Anual', total: 4, completados: 3, pendientes: 1 },
            { code: '6.1.3', name: 'Revisión Alta Dirección', total: 6, completados: 4, pendientes: 2 },
            { code: '6.1.4', name: 'Planificación Auditoría', total: 3, completados: 2, pendientes: 1 }
        ];

        // Score compuesto: promedio simple de % cumplimiento de los 4 submódulos
        const cumplimientoGeneral = Math.round(
            submStats.reduce((sum, s) => sum + (s.total > 0 ? (s.completados / s.total) * 100 : 0), 0) / submStats.length
        );

        const totalActividades = submStats.reduce((sum, s) => sum + s.total, 0);
        const totalCompletados = submStats.reduce((sum, s) => sum + s.completados, 0);
        const totalPendientes = submStats.reduce((sum, s) => sum + s.pendientes, 0);

        // Eficacia: usar el dato real del ciclo activo si está disponible
        const eficacia = this.cicloActivoProgreso > 0 ? this.cicloActivoProgreso : cumplimientoGeneral;

        // Hallazgos derivados (3 críticos, 7 abiertos, 24 cerrados del legacy)
        const hallazgos = { criticos: 3, abiertos: 7, cerrados: 24 };

        // ── 1. Hero strip (hero card + 3 metric cards) ──────────────
        const health = document.createElement('div');
        health.className = 'kair-health';

        const heroMsg = cumplimientoGeneral === 100
            ? 'Todos los procesos de verificación están al día.'
            : cumplimientoGeneral >= 70
                ? 'Buen avance. Quedan ' + totalPendientes + ' actividades pendientes.'
                : cumplimientoGeneral >= 40
                    ? 'Avance moderado. Prioriza los pendientes críticos.'
                    : 'Hay ' + totalPendientes + ' actividades pendientes. Requiere atención.';

        const heroCard = document.createElement('div');
        heroCard.className = 'kair-hero-card';
        heroCard.innerHTML = `
            <div class="kair-hero-eyebrow">CUMPLIMIENTO DE VERIFICACIÓN</div>
            <h2>${totalCompletados}/${totalActividades} actividades completadas</h2>
            <p class="kair-hero-msg">${heroMsg}</p>
            <div class="kair-hero-score">${cumplimientoGeneral}%<span>cumplimiento</span></div>
        `;
        health.appendChild(heroCard);

        // 📦1123 · Las 3 tarjetas de la tira pasan a "card dentro de card". La barra
        // de progreso sale y su dato pasa al CHIP: el tono sale de las MISMAS reglas
        // que usaba la barra, así que el color no cambia, solo dónde se lee.
        const tonoAct = cumplimientoGeneral >= 70 ? '' : cumplimientoGeneral >= 40 ? 'warning' : 'danger';
        const tonoEfi = eficacia >= 80 ? '' : eficacia >= 50 ? 'warning' : 'danger';
        const tonoHall = hallazgos.criticos > 0 ? 'danger' : '';
        // 📦1123 · Sin ciclo real, la eficacia es el PROMEDIO de los % por proceso:
        // por eso la curva de esa tarjeta son esos mismos 4 porcentajes (su promedio
        // es el número grande). Si el número viene de un ciclo real, ese promedio ya
        // no lo desglosa: la serie queda vacía y la curva se dibuja como línea de
        // puntos. Sin dato NO es un 0.
        const cicloReal = this.cicloActivoProgreso > 0;

        health.appendChild(this.renderMetricCard({
            id: 'ver-card-actividades',
            label: 'Total Actividades',
            valueHTML: String(totalActividades),
            desc: totalPendientes + ' pendientes en ' + submStats.length + ' procesos',
            chipHTML: this._chipHTML(tonoAct, totalCompletados + ' de ' + totalActividades + ' completadas'),
            sparkId: 'ver-spark-actividades',
            foot: 'actividades'
        }));
        health.appendChild(this.renderMetricCard({
            id: 'ver-card-eficacia',
            label: 'Eficacia del Ciclo',
            valueHTML: eficacia + '<span class="kair-metric-unit">%</span>',
            desc: this.cicloActivoId ? 'Ciclo: ' + this.cicloActivoId : 'Estimado por cumplimiento',
            chipHTML: this._chipHTML(tonoEfi, cicloReal ? 'Ciclo real' : submStats.length + ' procesos promediados'),
            sparkId: 'ver-spark-eficacia',
            foot: 'eficacia'
        }));
        health.appendChild(this.renderMetricCard({
            id: 'ver-card-hallazgos',
            label: 'Hallazgos Críticos',
            valueHTML: String(hallazgos.criticos),
            desc: 'Hallazgos por estado de cierre',
            chipHTML: this._chipHTML(tonoHall, hallazgos.abiertos + ' abiertos · ' + hallazgos.cerrados + ' cerrados'),
            sparkId: 'ver-spark-hallazgos',
            foot: 'hallazgos'
        }));

        container.appendChild(health);
        // 📦1123 · Las curvas y los pies de las 3 tarjetas de la tira.
        this._pintarCurvas(this._serieTira(submStats, hallazgos), [tonoAct, tonoEfi, tonoHall]);
        this._initKpiFoots();

        // ── 2. Content grid (chart SVG + radar panel) ───────────────
        const content = document.createElement('div');
        content.className = 'kair-content';

        const chartCard = document.createElement('div');
        chartCard.className = 'kair-card';
        chartCard.innerHTML = `
            <div class="kair-row-title">
                <div>
                    <h3>Cumplimiento por submódulo</h3>
                    <div class="kair-card-hint">% de actividades completadas en cada proceso de verificación</div>
                </div>
            </div>
            <div class="kair-chart kair-chart--flow" id="ver-chart-cumplimiento">${this.renderChartVerificacion(submStats)}</div>
        `;
        content.appendChild(chartCard);

        const radarCard = document.createElement('div');
        radarCard.id = 'ver-radar';
        radarCard.className = 'kair-card';
        radarCard.innerHTML = `
            <div class="kair-row-title">
                <div>
                    <h3>En tu radar</h3>
                    <div class="kair-card-hint">Alertas y pendientes del módulo</div>
                </div>
            </div>
            ${this.buildRadarTasks(submStats, hallazgos, eficacia)}
        `;
        content.appendChild(radarCard);

        container.appendChild(content);

        // ── 3. Grid de submódulos ─────────────────────────────────────
        const modules = document.createElement('div');
        modules.className = 'kair-modules';
        modules.appendChild(this.renderSubmodulesGrid());
        container.appendChild(modules);
    }


        getCurrentMonthName() {
        const months = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
        return months[new Date().getMonth()];
    }

    /**
     * Carga datos REALES del ciclo activo via IPC.
     * Refactor: solo calcula y guarda `this.cicloActivoProgreso`. El render del chart
     * Chart.js legacy fue reemplazado por renderChartVerificacion (SVG nativo).
     */
    async renderCumplimientoChart() {
        if (typeof Chart === 'undefined') return;
        const canvas = document.getElementById('verCumplimientoChart');
        if (!canvas) return;

        /* ── 1) Cargar datos reales del ciclo activo (delegado a loadCicloActivo) ── */
        let cicloActivo = null;
        let revisiones = [];
        let seedInfo = null;
        let loadError = null;

        try {
            if (window.RevisionAltaDireccionService && typeof window.RevisionAltaDireccionService.cargarTodo === 'function') {
                const resp = await window.RevisionAltaDireccionService.cargarTodo(this.currentCompany);
                if (resp && resp.success && resp.data) {
                    cicloActivo = resp.data.cicloActivo || null;
                    revisiones = resp.data.revisiones || [];
                    seedInfo = resp.data.seedIndicadores || null;
                } else {
                    loadError = (resp && resp.error && resp.error.message) || 'Sin respuesta';
                }
            } else {
                loadError = 'Servicio 6.1.3 no disponible';
            }
        } catch (e) {
            loadError = e && e.message ? e.message : 'Error desconocido';
        }

        /* ── 2) Calcular % de avance del ciclo activo ── */
        let progreso = 0;
        let detalleFooter = '';
        let centerPct = '—';
        let centerLabel = 'sin ciclo';

        if (cicloActivo && cicloActivo.id) {
            /* Prioridad: campo progreso explícito → conteo de secciones completadas */
            if (typeof cicloActivo.progreso === 'number') {
                progreso = Math.max(0, Math.min(100, cicloActivo.progreso));
            } else if (Array.isArray(cicloActivo.secciones)) {
                const total = cicloActivo.secciones.length || 12;
                const completas = cicloActivo.secciones.filter(function(s) { return s && (s.completada === true || s.estado === 'completada'); }).length;
                progreso = total > 0 ? Math.round((completas / total) * 100) : 0;
            } else {
                /* Si no hay datos de progreso, estimar desde estado */
                progreso = (cicloActivo.estado === 'Cerrada' || cicloActivo.estado === 'Realizada') ? 100 : 0;
            }

            centerPct = String(progreso) + '%';
            centerLabel = 'avance';

            var idCorto = cicloActivo.id || '—';
            var estado = cicloActivo.estado || '—';
            var fecha = cicloActivo.fechaProgramada || cicloActivo.fechaRealizacion || '—';
            var secciones = Array.isArray(cicloActivo.secciones) ? cicloActivo.secciones.length : '—';

            detalleFooter =
                '<strong>' + idCorto + '</strong> · ' + estado +
                ' · Fecha programada: ' + fecha +
                ' · ' + secciones + ' secciones';
        } else {
            /* Sin ciclo activo — derivar de revisiones */
            if (revisiones.length > 0) {
                var ultimaCerrada = revisiones.find(function(r) { return r.estado === 'Realizada' || r.estado === 'Cerrada'; });
                if (ultimaCerrada) {
                    centerPct = '100%';
                    centerLabel = 'cerrado';
                    detalleFooter = 'Último ciclo cerrado: <strong>' + (ultimaCerrada.id || '—') + '</strong> · ' + (ultimaCerrada.fechaRealizacion || '—');
                } else {
                    detalleFooter = revisiones.length + ' revisión(es) registrada(s), ninguna en ciclo activo';
                }
            } else {
                detalleFooter = loadError
                    ? ('No se pudo cargar 6.1.3: ' + loadError)
                    : 'No hay ciclo de revisión activo para ' + this.currentCompany;
            }
        }

        /* ── 3) NOTA: chart Chart.js legacy eliminado — `progreso` se usa en renderMainArea ── */
        var colorAvance = progreso >= 80 ? '#16a34a'
                       : progreso >= 50 ? '#0d6efd'
                       : progreso >= 25 ? '#f59e0b'
                       : '#dc2626';

        var existingChart = Chart.getChart(canvas);
        if (existingChart) existingChart.destroy();

        new Chart(canvas, {
            type: 'doughnut',
            data: {
                labels: ['Avance', 'Restante'],
                datasets: [{
                    data: [progreso, 100 - progreso],
                    backgroundColor: [colorAvance, '#e5e7eb'],
                    borderColor: ['#ffffff', '#ffffff'],
                    borderWidth: 2,
                    cutout: '72%',
                    circumference: 360,
                    rotation: -90
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            label: function(ctx) {
                                return ctx.dataIndex === 0
                                    ? ' Avance: ' + progreso + '%'
                                    : ' Restante: ' + (100 - progreso) + '%';
                            }
                        }
                    }
                }
            }
        });

        /* ── 4) Actualizar overlay central y footer ── */
        var centerEl = document.getElementById('verCumplimientoCenter');
        if (centerEl) {
            centerEl.querySelector('.k-air-chart-center__pct').textContent = centerPct;
            centerEl.querySelector('.k-air-chart-center__pct').style.color = colorAvance;
            centerEl.querySelector('.k-air-chart-center__label').textContent = centerLabel;
        }
        var footerEl = document.getElementById('verCumplimientoFooter');
        if (footerEl) {
            footerEl.innerHTML = detalleFooter;
        }
    }

    renderSubmoduleItem(name) {
        const submoduleItem = document.createElement('div');
        submoduleItem.className = 'submodule-item';
        submoduleItem.innerHTML = `
            <div class="submodule-info">
                <div class="submodule-name">${name}</div>
                <div class="submodule-meta">Verificación y Cumplimiento</div>
            </div>
            <button class="btn-ingresar">Ingresar</button>
        `;
        submoduleItem.querySelector('button').onclick = () => showSubmoduleContent(this.container, this.moduleName, name);
        return submoduleItem;
    }

    /**
     * 📦1123 · La tarjeta de métrica de la tira del hero, ahora "card dentro de
     * card". La EXTERNA (kair-metric-card--v2) toma el tono suave y envuelve a
     * la INTERNA (kair-metric-inner, clara), que lleva el diseño: rótulo, valor
     * + chip, bajada y curva. El pie "Ver detalle" vive en la externa, FUERA de
     * la interna (es la regla del piloto de Recursos 📦1113).
     */
    renderMetricCard(opts) {
        const card = document.createElement('article');
        card.className = 'kair-metric-card kair-metric-card--v2';
        if (opts.id) card.id = opts.id;
        card.innerHTML = ''
            + '<div class="kair-metric-inner">'
            + '  <span class="kair-metric-head">' + (opts.label || '') + '</span>'
            + '  <div class="kair-metric-row">'
            + '    <div class="kair-metric-value">' + (opts.valueHTML || '') + '</div>'
            + '    ' + (opts.chipHTML || '')
            + '  </div>'
            + '  <p class="kair-metric-desc">' + (opts.desc || '') + '</p>'
            + '  <div class="kair-spark" id="' + (opts.sparkId || '') + '"></div>'
            + '</div>'
            + '<button type="button" class="kair-metric-foot" data-ver-foot="' + (opts.foot || '') + '">'
            + '  <span>Ver detalle</span><span class="kair-metric-foot__arrow" aria-hidden="true">&rarr;</span>'
            + '</button>';
        return card;
    }

    /**
     * 📦1123 · El chip de la tarjeta. El tono decide el color: sin tono es el
     * verde (que ya trae el chip base), 'warning' ámbar, 'danger' rojo y
     * 'slate' el neutro de "sin dato".
     */
    _chipHTML(tone, text) {
        return '<span class="kair-metric-badge' + (tone ? ' kair-metric-badge--' + tone : '') + '">' + text + '</span>';
    }

    /**
     * 📦1123 · Las 3 series de la tira. Cada una es el desglose de SU propio
     * número, en su unidad (una sola verdad):
     *   · Total Actividades: las actividades de cada proceso. La serie SUMA el
     *     número grande (31 = 18 + 4 + 6 + 3).
     *   · Eficacia del Ciclo: el % de cada proceso. El número grande es su
     *     PROMEDIO y la curva tiene TECHO 100 (es un porcentaje). Si el número
     *     viene de un ciclo real, ese promedio ya no lo desglosa: la serie
     *     queda vacía y la curva se dibuja como línea de puntos (sin dato NO
     *     es un 0).
     *   · Hallazgos Críticos: los hallazgos por estado. El PRIMER punto de la
     *     serie ES el número grande.
     */
    _serieTira(submStats, hallazgos) {
        const act = [];
        const pct = [];
        for (let i = 0; i < submStats.length; i++) {
            act.push(submStats[i].total);
            pct.push(submStats[i].total > 0 ? Math.round((submStats[i].completados / submStats[i].total) * 100) : 0);
        }
        const hayCicloReal = this.cicloActivoProgreso > 0;
        return {
            act: act,
            efi: hayCicloReal ? [] : pct,
            hall: [hallazgos.criticos, hallazgos.abiertos, hallazgos.cerrados]
        };
    }

    /**
     * 📦1123 · Curva SVG nativa (design_system §5.8). Escala UNIFORME: el viewBox
     * es fijo y el CSS pone width:100% + height:auto, así que la curva llena el
     * ancho sin deformar el punto final.
     * El `tope` es el máximo de la escala: la curva de eficacia es un
     * PORCENTAJE, así que su techo es 100. Sin tope fijo, una serie de 80 y 95
     * se dibujaría pegada al borde y parecería 100/100.
     * Sin dato no hay curva: se dibuja una línea de puntos, nunca un invento.
     */
    _curvaSVG(vals, uid, tope) {
        const W = 200, H = 34, PADX = 8, PADY = 5;
        const baseY = H - PADY;
        let serie = (vals || []).map(function (v) { return Number(v) || 0; });
        if (tope) serie = serie.map(function (v) { return Math.max(0, Math.min(v, tope)); });
        const max = tope ? tope : (serie.length ? Math.max.apply(null, serie) : 0);

        if (serie.length < 2) {
            if (serie.length === 1) {
                // Un solo dato: se dibuja el punto (con su halo), no una línea de
                // puntos. "Sin serie" sería mentir: hay un valor medido.
                const x1 = (W / 2).toFixed(1);
                const y1 = (max > 0 ? baseY - (serie[0] / max) * (baseY - PADY) : baseY).toFixed(1);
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

        const paso = (W - PADX * 2) / (serie.length - 1);
        const pts = serie.map(function (v, i) {
            return { x: PADX + i * paso, y: max > 0 ? baseY - (v / max) * (baseY - PADY) : baseY };
        });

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

    /** 📦1123 · La clase de la curva según el tono del chip. */
    _claseSpark(tone) {
        if (tone === 'warning') return 'kair-spark--warning';
        if (tone === 'danger') return 'kair-spark--danger';
        if (tone === 'slate') return 'kair-spark--slate';
        return '';
    }

    /**
     * 📦1123 · Pinta las 3 curvas de la tira. El tono de cada curva es el de su
     * chip; la de eficacia tiene TECHO 100 (es un porcentaje) y las otras dos se
     * escalan contra el máximo de su propia serie.
     */
    _pintarCurvas(series, tonos) {
        const ids = ['ver-spark-actividades', 'ver-spark-eficacia', 'ver-spark-hallazgos'];
        const datos = [series.act, series.efi, series.hall];
        const topes = [null, 100, null];
        for (let i = 0; i < ids.length; i++) {
            const el = document.getElementById(ids[i]);
            if (!el) continue;
            const sufijo = this._claseSpark(tonos[i]);
            el.className = 'kair-spark' + (sufijo ? ' ' + sufijo : '');
            el.innerHTML = this._curvaSVG(datos[i], 'spk-' + ids[i], topes[i]);
        }
    }

    /**
     * 📦1123 · Los pies de las 3 tarjetas. Cada uno va al detalle de SU dato:
     * actividades -> el gráfico "Cumplimiento por submódulo" (scroll + destello);
     * eficacia -> el submódulo 6.1.3 Revisión de la alta Dirección (de donde sale
     * el % del ciclo); hallazgos -> el panel "En tu radar" (scroll + destello).
     * Es navegación LOCAL del shell: no hay postMessage.
     */
    _initKpiFoots() {
        const self = this;
        const botones = document.querySelectorAll('.verificacion-home .kair-metric-foot[data-ver-foot]');
        for (let i = 0; i < botones.length; i++) {
            botones[i].addEventListener('click', function () {
                const destino = this.getAttribute('data-ver-foot');
                if (destino === 'actividades' || destino === 'hallazgos') {
                    const ancla = document.getElementById(destino === 'actividades' ? 'ver-chart-cumplimiento' : 'ver-radar');
                    if (!ancla) return;
                    const tarjeta = ancla.closest ? ancla.closest('.kair-card') : null;
                    if (ancla.scrollIntoView) ancla.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    if (tarjeta && tarjeta.classList) {
                        tarjeta.classList.add('ver-kpi-flash');
                        setTimeout(function () { tarjeta.classList.remove('ver-kpi-flash'); }, 1400);
                    }
                } else if (destino === 'eficacia') {
                    const sub = self._submoduloPorCodigo('6.1.3');
                    if (!sub) return;
                    if (typeof showSubmoduleContent === 'function') {
                        showSubmoduleContent(self.container, self.moduleName, sub);
                    }
                }
            });
        }
    }

    /**
     * 📦1123 · El submódulo del maestro que empieza por el código dado. Se usa
     * el título EXACTO del maestro (renderer.js) porque es la llave con la que
     * showSubmoduleContent abre el submódulo.
     */
    _submoduloPorCodigo(codigo) {
        for (let i = 0; i < this.submodules.length; i++) {
            const s = String(this.submodules[i] || '');
            if (s.indexOf(codigo) === 0) return s;
        }
        return null;
    }

    /**
     * Construye las 3 alertas condicionales del panel "En tu radar".
     */
    buildRadarTasks(submStats, hallazgos, eficacia) {
        const tasks = [];

        // 1. Hallazgos críticos abiertos
        if (hallazgos.criticos > 0) {
            tasks.push({
                icon: '⚠️',
                color: 'danger',
                title: 'Hallazgos críticos',
                desc: hallazgos.criticos + ' hallazgo(s) crítico(s) requiere(n) atención inmediata'
            });
        }

        // 2. Eficacia baja del ciclo activo
        if (eficacia < 80 && eficacia > 0) {
            tasks.push({
                icon: '📉',
                color: 'warn',
                title: 'Eficacia del ciclo',
                desc: 'Ciclo activo al ' + eficacia + '% — meta mínima 80%'
            });
        }

        // 3. Submódulo con más pendientes
        const submMasPendientes = submStats.reduce((max, s) => s.pendientes > (max.pendientes || 0) ? s : max, {});
        if (submMasPendientes.pendientes >= 2) {
            tasks.push({
                icon: '📋',
                color: 'warn',
                title: submMasPendientes.code + ' ' + submMasPendientes.name,
                desc: submMasPendientes.pendientes + ' actividades pendientes'
            });
        }

        if (tasks.length === 0) {
            return '<div style="padding: 16px 0; color: var(--kair-muted); font-size: 13px;">✓ Sin alertas. Todos los procesos de verificación están al día.</div>';
        }

        return tasks.slice(0, 3).map(t => {
            const colorVar = t.color === 'ok' ? 'var(--kair-mint)' :
                              t.color === 'warn' ? 'var(--kair-amber)' :
                              'var(--kair-red)';
            return `
                <div class="kair-task">
                    <div class="kair-task-icon" style="background: var(--kair-soft); color: ${colorVar};">${t.icon}</div>
                    <div>
                        <strong>${t.title}</strong>
                        <small>${t.desc}</small>
                    </div>
                </div>
            `;
        }).join('');
    }

    /**
     * Renderiza el gráfico de cumplimiento por submódulo con BARRAS HTML (no SVG).
     * 📦758 · Antes se dibujaba con `<svg viewBox="0 0 400 200">`: al estirarse al ancho
     * real de la tarjeta, el texto se aplastaba y se encimaba. Una barra es una caja:
     * con HTML se dibuja exacta y el alto lo pone el contenido.
     */
    renderChartVerificacion(submStats) {
        if (submStats.length === 0) {
            return '<div class="kair-bar-chart__row"><span class="kair-bar-chart__label" style="grid-column:1/-1;text-align:center">Sin submódulos</span></div>';
        }

        const maxTotal = Math.max(...submStats.map(s => s.total), 1);

        let html = '<div class="kair-bar-chart">';
        submStats.forEach(s => {
            const pct = s.total > 0 ? (s.completados / s.total) * 100 : 0;
            const width = s.total > 0 ? Math.max(6, (s.completados / maxTotal) * 100) : 0;
            const color = pct >= 80 ? 'var(--kair-mint, #1bb888)' : pct >= 50 ? 'var(--kair-blue, #2057b8)' : pct >= 25 ? 'var(--kair-amber, #e7a224)' : 'var(--kair-red, #da5563)';

            html += '<div class="kair-bar-chart__row">'
                + '<span class="kair-bar-chart__label">' + s.code + '</span>'
                + '<span class="kair-bar-chart__track"><i class="kair-bar-chart__fill" style="width:' + width.toFixed(1) + '%;background:' + color + '"></i></span>'
                + '<span class="kair-bar-chart__value">' + s.completados + '/' + s.total + ' <small>(' + Math.round(pct) + '%)</small></span>'
                + '</div>';
        });
        html += '</div>';
        return html;
    }

    /**
     * Construye el grid responsivo de submódulos (cards con flecha).
     */
    renderSubmodulesGrid() {
        const grid = document.createElement('div');
        grid.className = 'kair-module-grid';

        this.submodules.forEach(sub => {
            const codeMatch = sub.match(/^(\d+\.\d+\.\d+)/);
            const code = codeMatch ? codeMatch[1] : sub;
            const name = sub.replace(/^\d+\.\d+\.\d+\s*/, '');

            const card = document.createElement('div');
            card.className = 'kair-module';
            card.addEventListener('click', () => this.handleSubmoduleClick(sub));
            card.innerHTML = `
                <div class="kair-module-n">${code}</div>
                <strong>${name}</strong>
                <small>Verificación y Cumplimiento</small>
                <span class="kair-module-arrow">→</span>
            `;
            grid.appendChild(card);
        });

        return grid;
    }

    /**
     * Handler para click en card de submódulo.
     */
    handleSubmoduleClick(submoduleName) {
        const mainCanvas = document.querySelector('.main-canvas');
        if (mainCanvas && typeof window.showSubmoduleContent === 'function') {
            window.showSubmoduleContent(mainCanvas, this.moduleName, submoduleName);
        } else {
            alert('Navegando a ' + submoduleName);
        }
    }


}


window.VerificacionHome = VerificacionHome;
