// gestion-salud-home.js - Componente para el home del módulo "Gestión de la Salud"
// 📦754 · Rediseño premium visual (header minimal + hero + 3 metric cards + chart + radar + grid).

/* ─────────────────────────────────────────────────────────────────────────────
   📦763 — MEMORIA DE SESIÓN DEL HOME DE SALUD (faltaba por completo)

   `refreshStats()` y el primer `renderMainArea` usaban `window._saludHomeState`
   (`.cache` y `.lastUpdate`, dos Map por empresa) pero **ese objeto nunca se creaba
   en ningún archivo**. La consecuencia era un error en consola al abrir el módulo:

     [SALUD] Error refrescando estadísticas:
     TypeError: Cannot read properties of undefined (reading 'cache')

   y, como el `throw` cortaba la función ANTES de guardar, `this.saludStats` tampoco
   se asignaba: el home quedaba sin datos y el hero mostraba 0 %.

   Se define acá, una sola vez, al cargar el archivo. Es idempotente: si por algún
   motivo ya existiera (otra versión cargada antes), se respeta.
   ───────────────────────────────────────────────────────────────────────────── */
window._saludHomeState = window._saludHomeState || {
    cache: new Map(),        // empresa -> datos normalizados del home
    lastUpdate: new Map()    // empresa -> marca de tiempo de la última carga
};

class GestionSaludHome {
    constructor(container, moduleName, submodules, companyName) {
        this.container = container;
        this.moduleName = moduleName;
        this.submodules = submodules;
        // 📦748 · Aceptar currentCompany como parámetro del shell (misma forma que Recursos).
        this.currentCompany = companyName || this.getCurrentCompany() || null;
        this.saludStats = null;
    }

    getCurrentCompany() {
        if (window.currentCompany && window.currentCompany !== 'default_company') return window.currentCompany;
        if (window.rendererState && window.rendererState.selectedCompany) return window.rendererState.selectedCompany;
        if (window.currentModule && window.currentModule.company) return window.currentModule.company;
        const domCompany = document.getElementById('company-name');
        if (domCompany && domCompany.textContent && domCompany.textContent !== 'Empresa') return domCompany.textContent.trim();
        return localStorage.getItem('currentCompanyName') || 'default_company';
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
                    <span>Salud</span>
                </div>
                <h1>Gestión de la Salud</h1>
            </div>
        `;
        layout.appendChild(header);

        // Contenedor Principal
        const contentContainer = document.createElement('div');
        contentContainer.className = 'gestion-salud-home';
        contentContainer.id = 'app-container';

        // Área Principal
        const mainArea = document.createElement('div');
        mainArea.className = 'main-area';
        mainArea.style.flex = '1';

        // 📦491 — Skeleton mientras cargan las estadísticas de Gestión Salud
                // 📦756 — Esqueleto del home con las MISMAS clases y espacios que el contenido real
        // (hero + 3 metricas + 2 tarjetas + grilla de submodulos). Antes era
        // KairSkeleton.kpiStrip(N) [+ chartBars], que dibujaba 4 tarjetas genéricas de otra
        // forma/radio/alto: al llegar los datos TODO saltaba de lugar.
        mainArea.innerHTML = KairSkeleton.home({ metrics: 3, rows: 4, modules: 6 });

        contentContainer.appendChild(mainArea);
        layout.appendChild(contentContainer);
        this.container.appendChild(layout);

        // 200ms para que el browser pinte el skeleton
        await new Promise(r => setTimeout(r, 200));

        // 3. Cargar estadísticas reales
        await this.refreshStats();

        // 4. Renderizar contenido premium (limpia el skeleton)
        await this.renderMainArea(mainArea);

        // 📦754 · El rediseño premium usa SVG (renderChartSalud) en vez de Chart.js.
        // renderAccidentesChart ya no aplica al home — los canvases Chart.js no existen en el nuevo layout.
        // El método queda vivo por si se necesita en otros submódulos.
    }

    /**
     * Refresca las estadísticas en segundo plano y actualiza los widgets existentes.
     *
     * 📦763 · Dos correcciones acá:
     *   1. `this.saludStats` NUNCA se asignaba. El render activo (`renderMainArea`,
     *      el de la línea ~1036) lee `this.saludStats`, así que quedaba siempre en
     *      `null` y el home mostraba todo en 0. Los datos se guardaban solo en la
     *      caché de sesión, que nadie leía.
     *   2. Se pasa cada respuesta por `_adaptarRespuestasSalud()` porque el backend
     *      usa OTROS nombres de campo que el render (ver el comentario del helper).
     *      Sin el adaptador, la misma función que arregla el error habría dejado el
     *      panel mostrando 0 donde el backend SÍ tiene datos (ej.: ausentismo tiene
     *      5 casos y el render esperaba `totalTrabajadores`).
     */
    async refreshStats() {
        const company = this.currentCompany;
        console.log(`[SALUD] Refrescando estadísticas para ${company}...`);

        try {
            // Ejecutar peticiones en paralelo (main.js responderá rápido gracias a su caché de archivos)
      const [recursosResult, ausResult, accResult, examResult, segResult, remResult, indicadoresResult] = await Promise.all([
        window.electronAPI.getRecursosStats(company),
        window.electronAPI.getAusentismoStats(company, 'year'),
        window.electronAPI.getAccidentesStats(company),
        window.electronAPI.getExamenesStats(company),
        window.electronAPI.getSaludSeguimientosStats(company),
        window.electronAPI.getRemisionesStats(company),
        window.electronAPI.getIndicadoresSaludStats(company)
      ]);

      const newData = this._adaptarRespuestasSalud({
        recursos: recursosResult,
        ausentismo: ausResult,
        accidentes: accResult,
        examenes: examResult,
        seguimientos: segResult,
        remisiones: remResult,
        indicadores: indicadoresResult
      });

            // 📦763 · Guardar en la memoria de sesión, DEFENSIVO:
            // si por lo que sea no estuviera definida, se crea acá en vez de tirar
            // un TypeError que corta toda la carga (era el error de consola).
            if (!window._saludHomeState) {
                window._saludHomeState = { cache: new Map(), lastUpdate: new Map() };
            }
            window._saludHomeState.cache.set(company, newData);
            window._saludHomeState.lastUpdate.set(company, Date.now());

            // 📦763 · Asignar al estado del componente: es lo que LEE el render.
            this.saludStats = newData;

            // Actualizar widgets si el componente sigue montado
            this.updateWidgetsUI(newData);

        } catch (error) {
            console.error('[SALUD] Error refrescando estadísticas:', error);
        }
    }

    /**
     * 📦763 — Adaptador de nombres: BACKEND → RENDER.
     *
     * Los manejadores de `main.js` devuelven nombres de campo DISTINTOS a los que lee
     * `renderMainArea`. Verificado midiendo las 7 respuestas con la empresa real:
     *
     *   ausentismo   -> { pendientes, activos, cerrados, total }   (el render lee tasaAusentismo / totalTrabajadores)
     *   accidentes   -> { totalYear, mesActual, mensual[12] }      (el render lee total / investigados / pendientes)
     *   examenes     -> { totalYear, mesActual }                   (el render lee totalExamenes / realizados / pendientes)
     *   seguimientos -> { totalAnio, realizadosAnio }              (el render lee total / completados / pendientes)
     *
     * Mapeo aplicado (evidencia, no suposición):
     *   accidentes.total        <- totalYear      (accidentes del año en curso)
     *   accidentes.pendientes   <- totalYear      (el backend NO distingue investigados:
     *                                              se asume pendiente, como hacía el widget
     *                                              original de este mismo archivo)
     *   examenes.totalExamenes  <- totalYear
     *   examenes.realizados     <- mesActual
     *   seguimientos.total      <- totalAnio + realizadosAnio (TODOS los casos)
     *   seguimientos.completados<- realizadosAnio (cerrados)
     *   seguimientos.pendientes <- totalAnio (los que siguen abiertos)
     *   ausentismo.totalCasos   <- total          (dato NUEVO y correcto que antes se perdía;
     *                                              NO se inventa `totalTrabajadores` porque el
     *                                              backend no lo informa: se deja 0 para que el
     *                                              render no calcule una tasa falsa)
     *
     * Los campos que el backend no informa quedan en 0 en vez de `undefined`: así el
     * render no propaga `NaN` a los porcentajes ni al gráfico.
     */
    _adaptarRespuestasSalud(r) {
        /* A prueba de fallos: si llega sin argumento (por ejemplo porque una consulta
           falló antes de armar el objeto), se sigue con un objeto vacío en vez de
           romper. Devuelve todo en 0 / null, que es exactamente lo que el render
           espera para una empresa sin datos. */
        r = r || {};
        const datos = (res) => (res && res.success !== false)
            ? (res.data !== undefined ? res.data : (res.stats !== undefined ? res.stats : null))
            : null;
        const num = (v) => (typeof v === 'number' && isFinite(v)) ? v : 0;

        const aus = datos(r.ausentismo) || {};
        const acc = datos(r.accidentes) || {};
        const exa = datos(r.examenes) || {};
        const seg = datos(r.seguimientos) || {};
        const rec = datos(r.recursos) || {};
        const rem = datos(r.remisiones) || {};
        const ind = datos(r.indicadores) || {};

        const accTotal = num(acc.totalYear);
        const exaTotal = num(exa.totalYear);
        const segTotal = num(seg.totalAnio);
        const segHechos = num(seg.realizadosAnio);

        return {
            // `recursos.stats` puede venir en null (empresa sin datos): no hay que romper
            inducciones: (rec && rec.inducciones) ? rec.inducciones : null,
            ausentismo: {
                totalCasos: num(aus.total),
                pendientes: num(aus.pendientes),
                activos: num(aus.activos),
                cerrados: num(aus.cerrados),
                // El backend no informa trabajadores ni tasa: se dejan en 0 para que el
                // render no arme una tasa con datos que no existen.
                totalTrabajadores: 0,
                tasaAusentismo: 0,
                diasPerdidos: 0
            },
            accidentes: {
                total: accTotal,
                pendientes: accTotal,
                investigados: 0,
                mensual: Array.isArray(acc.mensual) ? acc.mensual : []
            },
            examenes: {
                totalExamenes: exaTotal,
                realizados: num(exa.mesActual),
                pendientes: Math.max(0, exaTotal - num(exa.mesActual)),
                // 📦1130 · Serie de 12 meses para la curva de la card.
                mensual: Array.isArray(exa.mensual) ? exa.mensual : []
            },
            seguimientos: {
                // 📦1130 · El backend separa los casos: `totalAnio` son los que
                // SIGUEN abiertos (sin recuperar) y `realizadosAnio` los ya cerrados.
                // El denominador de la card tiene que ser el TOTAL de casos
                // (abiertos + cerrados): antes se usaba solo el grupo de abiertos,
                // y con eso el "% de cumplimiento" podia dar mas de 100% y el
                // badge "N pendientes" contaba mal.
                total: segTotal + segHechos,
                completados: segHechos,
                pendientes: segTotal,
                // 📦1130 · Serie de 12 meses para la curva de la card.
                mensual: Array.isArray(seg.mensual) ? seg.mensual : []
            },
            remisiones: rem && typeof rem === 'object' ? rem : {},
            indicadores: ind && typeof ind === 'object' ? ind : {}
        };
    }

    updateWidgetsUI(data) {
        if (!data) return;

        /* 📦763 — ORIGEN DEL ERROR DE CONSOLA.
           Esta función es del sistema de WIDGETS viejo (`this.widgets.*`), que el
           rediseño premium dejó sin usar: `this.widgets` **nunca se inicializa** (no
           hay `this.widgets = {}` en el constructor ni en ningún lado del archivo) y
           los `create*Widget()` son código muerto. Las guardas de cada línea eran
           `if (data.X && this.widgets.X)`: la segunda mitad lanzaba
           `TypeError: Cannot read properties of undefined (reading 'ausentismo')`
           —el nombre de la propiedad es el que se estaba leyendo— y ese `throw` lo
           atrapaba el catch de `refreshStats`, que lo mostraba como
           "[SALUD] Error refrescando estadísticas". El error NO era de la caché: era
           esta línea, y la caché era un problema aparte (también corregido arriba).
           Se sale temprano si no hay widgets en vez de tocar propiedades de undefined. */
        if (!this.widgets) return;

        // Actualizar Inducciones
        if (data.inducciones && this.widgets.inducciones) {
            this.widgets.inducciones.update(data.inducciones);
        }
        // Actualizar Ausentismo
        if (data.ausentismo && this.widgets.ausentismo) {
            this.widgets.ausentismo.update(data.ausentismo);
        }
        // Actualizar Accidentes
        if (data.accidentes && this.widgets.accidentes) {
            this.widgets.accidentes.update(data.accidentes);
        }
        // Actualizar Exámenes
        if (data.examenes && this.widgets.examenes) {
            this.widgets.examenes.update(data.examenes);
        }
        // Actualizar Seguimientos
        if (data.seguimientos && this.widgets.seguimientos) {
            this.widgets.seguimientos.update(data.seguimientos);
        }
        // Actualizar Remisiones
        if (data.remisiones && this.widgets.remisiones) {
            this.widgets.remisiones.update(data.remisiones);
        }
        // Actualizar gráfica de accidentes
if (data.accidentes) {
this.renderAccidentesChart(data.accidentes);
}
if (data.indicadores) {
    // 📦763 · Guarda de existencia: si el método no estuviera definido, esto lanzaba
    // otro TypeError que el catch de refreshStats reportaba igual que el anterior.
    if (typeof this.renderIndicesChart === 'function') {
        this.renderIndicesChart(data.indicadores);
    }
}
    }

    renderAccidentesChart(data) {
        if (typeof Chart === 'undefined') return;
        const canvas = document.getElementById('saludAccidentesChart');
        if (!canvas) return;

        const monthlyData = data && data.mensual ? data.mensual : Array(12).fill(0);
        const labels = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
        
        // Detectar mes actual para resaltar
        const currentMonth = new Date().getMonth();
        const barColors = monthlyData.map((count, i) => {
            if (count === 0) return 'rgba(40, 167, 69, 0.5)';
            return i === currentMonth ? 'rgba(23, 78, 166, 0.8)' : 'rgba(220, 53, 69, 0.7)';
        });
        const borderColors = monthlyData.map((count, i) => {
            if (count === 0) return '#28a745';
            return i === currentMonth ? '#174ea6' : '#dc3545';
        });

        const existingChart = Chart.getChart(canvas);
        if (existingChart) existingChart.destroy();

        new Chart(canvas, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Accidentes',
                    data: monthlyData,
                    borderColor: '#174ea6',
                    backgroundColor: 'rgba(23, 78, 166, 0.08)',
                    borderWidth: 2,
                    tension: 0.3,
                    fill: true,
                    pointBackgroundColor: barColors,
                    pointBorderColor: '#ffffff',
                    pointBorderWidth: 1,
                    pointRadius: 4,
                    pointHoverRadius: 6
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            label: (ctx) => ` ${ctx.raw} accidente${ctx.raw !== 1 ? 's' : ''}`
                        }
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        suggestedMax: 5,
                        ticks: { stepSize: 1, precision: 0, maxTicksLimit: 6 },
                        title: { display: true, text: 'Cantidad', font: { size: 10 } },
                        grid: { display: false }
                    },
                    x: {
                        grid: { display: false }
                    }
                }
            }
});
}

renderIndicesChart(indicadores) {
if (typeof Chart === 'undefined') return;
const canvas = document.getElementById('saludIndicesChart');
if (!canvas) return;

const labels = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];

const freqData = indicadores && indicadores.frecuenciaMensual
  ? indicadores.frecuenciaMensual.map(m => m.indiceFrecuencia)
  : Array(12).fill(0);
const sevData = indicadores && indicadores.severidadMensual
  ? indicadores.severidadMensual.map(m => m.indiceSeveridad)
  : Array(12).fill(0);
const mortData = indicadores && indicadores.eventosMortalesMensual
  ? indicadores.eventosMortalesMensual.map(m => m.eventosMortales)
  : Array(12).fill(0);

const metaFrecuencia = indicadores && indicadores.config ? (indicadores.config.metaFrecuencia || 0) : 0;
const metaSeveridad = indicadores && indicadores.config ? (indicadores.config.metaSeveridad || 0) : 0;

const existingChart = Chart.getChart(canvas);
if (existingChart) existingChart.destroy();

const metaPlugin = {
  id: 'metaLines',
  afterDraw(chart) {
    const ctx = chart.ctx;
    const yAxis = chart.scales.y;
    const xAxis = chart.scales.x;

    if (metaFrecuencia > 0 && yAxis) {
      const yPixel = yAxis.getPixelForValue(metaFrecuencia);
      if (yPixel >= yAxis.top && yPixel <= yAxis.bottom) {
        ctx.save();
        ctx.beginPath();
        ctx.setLineDash([6, 4]);
        ctx.strokeStyle = '#174ea6';
        ctx.lineWidth = 1.5;
        ctx.moveTo(xAxis.left, yPixel);
        ctx.lineTo(xAxis.right, yPixel);
        ctx.stroke();
        ctx.fillStyle = '#174ea6';
        ctx.font = '10px Segoe UI, Roboto, sans-serif';
        ctx.fillText('Meta IF', xAxis.right - 40, yPixel - 4);
        ctx.restore();
      }
    }

    if (metaSeveridad > 0 && yAxis) {
      const yPixel = yAxis.getPixelForValue(metaSeveridad);
      if (yPixel >= yAxis.top && yPixel <= yAxis.bottom) {
        ctx.save();
        ctx.beginPath();
        ctx.setLineDash([6, 4]);
        ctx.strokeStyle = '#b8860b';
        ctx.lineWidth = 1.5;
        ctx.moveTo(xAxis.left, yPixel);
        ctx.lineTo(xAxis.right, yPixel);
        ctx.stroke();
        ctx.fillStyle = '#b8860b';
        ctx.font = '10px Segoe UI, Roboto, sans-serif';
        ctx.fillText('Meta IS', xAxis.right - 40, yPixel - 4);
        ctx.restore();
      }
    }
  }
};

new Chart(canvas, {
  type: 'bar',
  data: {
    labels: labels,
    datasets: [
      {
        label: 'Índice Frecuencia (3.3.1)',
        data: freqData,
        backgroundColor: 'rgba(23, 78, 166, 0.7)',
        borderColor: '#174ea6',
        borderWidth: 1,
        yAxisID: 'y',
        order: 2
      },
      {
        label: 'Índice Severidad (3.3.2)',
        data: sevData,
        backgroundColor: 'rgba(255, 193, 7, 0.7)',
        borderColor: '#ffc107',
        borderWidth: 1,
        yAxisID: 'y',
        order: 2
      },
      {
        label: 'Mortalidad (3.3.3)',
        data: mortData,
        type: 'line',
        borderColor: '#dc3545',
        backgroundColor: 'rgba(220, 53, 69, 0.1)',
        borderWidth: 2,
        pointBackgroundColor: '#dc3545',
        pointRadius: 4,
        pointHoverRadius: 6,
        fill: true,
        tension: 0.3,
        yAxisID: 'y1',
        order: 1
      }
    ]
  },
  plugins: [metaPlugin],
  options: {
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
      mode: 'index',
      intersect: false
    },
    plugins: {
      legend: {
        display: true,
        position: 'bottom',
        labels: {
          font: { size: 10 },
          boxWidth: 12,
          padding: 8
        }
      },
      tooltip: {
        callbacks: {
          label: function(ctx) {
            const label = ctx.dataset.label || '';
            const value = ctx.raw;
            if (ctx.dataset.yAxisID === 'y1') {
              return ` ${label}: ${value} evento${value !== 1 ? 's' : ''}`;
            }
            return ` ${label}: ${value}`;
          }
        }
      }
    },
    scales: {
      y: {
        type: 'linear',
        position: 'left',
        beginAtZero: true,
        title: {
          display: true,
          text: 'Índice (IF / IS)',
          font: { size: 10 }
        },
        ticks: { font: { size: 9 } },
        grid: { display: false }
      },
      y1: {
        type: 'linear',
        position: 'right',
        beginAtZero: true,
        title: {
          display: true,
          text: 'Eventos Mortales',
          font: { size: 10 }
        },
        ticks: {
          stepSize: 1,
          precision: 0,
          font: { size: 9 }
        },
        grid: { display: false }
      },
      x: {
        grid: { display: false }
      }
    }
  }
});
}

renderMainArea(container) {
        // 📦491-fix — Limpiar skeleton antes de pintar widgets reales
        container.innerHTML = '';

        const widgetsContainer = document.createElement('div');
        widgetsContainer.className = 'widgets-container';

        // Obtener datos iniciales del caché de sesión si existen
        // 📦763 · Defensivo: si la memoria de sesión no estuviera disponible, se sigue
        // con un objeto vacío en vez de tirar un TypeError (misma causa raíz del error
        // de consola que se corrigió en refreshStats).
        const cachedData = (window._saludHomeState && window._saludHomeState.cache)
            ? (window._saludHomeState.cache.get(this.currentCompany) || {})
            : {};

        // Crear widgets pasando datos cacheados para renderizado instantáneo
        const examenesWidget = this.createExamenesWidget(cachedData.examenes);
        const accidentesWidget = this.createAccidentesWidget(cachedData.accidentes);
        const remisionesWidget = this.createRemisionesWidget(cachedData.remisiones);
        const seguimientosWidget = this.createSeguimientosWidget(cachedData.seguimientos);
        const ausentismoWidget = this.createAusentismoWidget(cachedData.ausentismo);
        const induccionesWidget = this.createInduccionesWidget(cachedData.inducciones);

        widgetsContainer.appendChild(examenesWidget);
        widgetsContainer.appendChild(accidentesWidget);
        widgetsContainer.appendChild(remisionesWidget);
        widgetsContainer.appendChild(seguimientosWidget);
        widgetsContainer.appendChild(ausentismoWidget);
        widgetsContainer.appendChild(induccionesWidget);

container.appendChild(widgetsContainer);

const chartsGrid = document.createElement('div');
chartsGrid.className = 'charts-grid-salud';

const chartContainer = document.createElement('div');
chartContainer.className = 'chart-container';
chartContainer.innerHTML = `
<h3>Accidentes por Mes — ${new Date().getFullYear()}</h3>
<div class="chart-placeholder" style="padding: 0.5rem 0;">
<canvas id="saludAccidentesChart"></canvas>
</div>
`;
chartsGrid.appendChild(chartContainer);

const indicesChartContainer = document.createElement('div');
indicesChartContainer.className = 'chart-container';
indicesChartContainer.innerHTML = `
<h3>Índices de Accidentalidad — ${new Date().getFullYear()}</h3>
<div class="chart-placeholder" style="padding: 0.5rem 0;">
<canvas id="saludIndicesChart"></canvas>
</div>
`;
chartsGrid.appendChild(indicesChartContainer);

container.appendChild(chartsGrid);

setTimeout(() => {
this.renderAccidentesChart(cachedData.accidentes || { mensual: Array(12).fill(0) });
this.renderIndicesChart(cachedData.indicadores || null);
}, 50);
        
        // Listado de submódulos
        const submodulesContainer = document.createElement('div');
        submodulesContainer.className = 'submodules-container';
        submodulesContainer.innerHTML = `<h3>Submódulos</h3>`;
        
        const submodulesList = document.createElement('div');
        submodulesList.className = 'submodules-list';
        
        this.submodules.forEach(submodule => {
            submodulesList.appendChild(this.renderSubmoduleItem(submodule));
        });
        
        submodulesContainer.appendChild(submodulesList);
        container.appendChild(submodulesContainer);
    }

    /**
     * Widget de Seguimientos Médicos con Toggle Año/Mes
     */
    createSeguimientosWidget(initialData) {
        const widget = document.createElement('div');
        widget.className = 'widget k-budget-card';
        
        let currentMode = 'year';
        let data = initialData;

        const render = () => {
            const displayData = data || { totalAnio: 0, realizadosAnio: 0, totalMes: 0, realizadosMes: 0, year: '—', mes: '—' };
            const pendientes = currentMode === 'year' ? displayData.totalAnio : displayData.totalMes;
            const realizados = currentMode === 'year' ? displayData.realizadosAnio : displayData.realizadosMes;
            const badge = currentMode === 'year' ? displayData.year : (displayData.mes || '').substring(0,3);

            widget.innerHTML = `
                <div class="kb-header">
                    <span class="kb-title">Seguimientos Médicos</span>
                    <span class="kb-badge bg-primary" style="background-color: var(--k-primary) !important;">${badge}</span>
                </div>
                <div class="ausentismo-toggles">
                    <button class="ausentismo-toggle ${currentMode==='year'?'active':''}" data-mode="year">Año</button>
                    <button class="ausentismo-toggle ${currentMode==='month'?'active':''}" data-mode="month">Mes</button>
                </div>
                <div class="kb-amount" style="text-align:center;">
                    <span>${pendientes}</span>
                </div>
<div style="font-size:0.72rem;color:var(--k-text-muted);text-align:center;margin-bottom:4px;">
Casos pendientes (incapacidad > 15 días)
                </div>
                <div class="kb-footer">
                    <div>
                        <div class="kb-label">Pendientes</div>
                        <div class="kb-value kb-rem">${pendientes}</div>
                    </div>
                    <div style="text-align:right;">
                        <div class="kb-label">Realizados</div>
                        <div class="kb-value kb-exec">${realizados}</div>
                    </div>
                </div>
            `;

            // Re-asignar eventos de toggle
            widget.querySelectorAll('.ausentismo-toggle').forEach(btn => {
                btn.onclick = () => {
                    currentMode = btn.dataset.mode;
                    render();
                };
            });
        };

        this.widgets.seguimientos = {
            update: (newData) => { data = newData; render(); }
        };

        render();
        return widget;
    }

    /**
     * Widget de Ausentismo con Toggle Año/Mes
     */
    createAusentismoWidget(initialData) {
        const widget = document.createElement('div');
        widget.className = 'widget k-budget-card';
        
        let currentMode = 'year';
        let data = initialData;

        const render = () => {
            const displayData = data || { total: 0, mesActual: 0, year: '—', mes: '—' };
            const value = currentMode === 'year' ? displayData.total : displayData.mesActual;
            const badge = currentMode === 'year' ? displayData.year : (displayData.mes || '').substring(0,3);

            widget.innerHTML = `
                <div class="kb-header">
                    <span class="kb-title">Ausentismo Médico</span>
                    <span class="kb-badge bg-success">${badge}</span>
                </div>
                <div class="ausentismo-toggles">
                    <button class="ausentismo-toggle ${currentMode==='year'?'active':''}" data-mode="year">Año</button>
                    <button class="ausentismo-toggle ${currentMode==='month'?'active':''}" data-mode="month">Mes</button>
                </div>
                <div class="kb-amount" style="text-align:center;">
                    <span>${value}</span>
                </div>
<div style="font-size:0.72rem;color:var(--k-text-muted);text-align:center;margin-bottom:4px;">
Incapacidades registradas
                </div>
                <div class="kb-footer">
                    <div>
                        <div class="kb-label">Total Año</div>
                        <div class="kb-value kb-exec">${displayData.total}</div>
                    </div>
                    <div style="text-align:right;">
                        <div class="kb-label">Mes Actual</div>
                        <div class="kb-value kb-rem">${displayData.mesActual}</div>
                    </div>
                </div>
            `;

            widget.querySelectorAll('.ausentismo-toggle').forEach(btn => {
                btn.onclick = () => {
                    currentMode = btn.dataset.mode;
                    render();
                };
            });
        };

        this.widgets.ausentismo = {
            update: (newData) => { data = newData; render(); }
        };

        render();
        return widget;
    }

    /**
     * Widget de Exámenes Médicos con Toggle Año/Mes
     */
    createExamenesWidget(initialData) {
        const widget = document.createElement('div');
        widget.className = 'widget k-budget-card';
        
        let currentMode = 'year';
        let data = initialData;

        const render = () => {
            const displayData = data || { totalYear: 0, mesActual: 0, year: '—', mes: '—' };
            const value = currentMode === 'year' ? displayData.totalYear : displayData.mesActual;
            const badge = currentMode === 'year' ? displayData.year : (displayData.mes || '').substring(0,3);

            widget.innerHTML = `
                <div class="kb-header">
                    <span class="kb-title">Exámenes Médicos</span>
                    <span class="kb-badge bg-success">${badge}</span>
                </div>
                <div class="ausentismo-toggles">
                    <button class="ausentismo-toggle ${currentMode==='year'?'active':''}" data-mode="year">Año</button>
                    <button class="ausentismo-toggle ${currentMode==='month'?'active':''}" data-mode="month">Mes</button>
                </div>
                <div class="kb-amount" style="text-align:center;">
                    <span>${value}</span>
                </div>
<div style="font-size:0.72rem;color:var(--k-text-muted);text-align:center;margin-bottom:4px;">
Evaluaciones médicas
                </div>
                <div class="kb-footer">
                    <div>
                        <div class="kb-label">Total Año</div>
                        <div class="kb-value kb-exec">${displayData.totalYear}</div>
                    </div>
                    <div style="text-align:right;">
                        <div class="kb-label">Mes Actual</div>
                        <div class="kb-value kb-rem">${displayData.mesActual}</div>
                    </div>
                </div>
            `;

            widget.querySelectorAll('.ausentismo-toggle').forEach(btn => {
                btn.onclick = () => {
                    currentMode = btn.dataset.mode;
                    render();
                };
            });
        };

        this.widgets.examenes = {
            update: (newData) => { data = newData; render(); }
        };

        render();
        return widget;
    }

    /**
     * Widget de Accidentes Reportados con Toggle Año/Mes
     */
    createAccidentesWidget(initialData) {
        const widget = document.createElement('div');
        widget.className = 'widget k-budget-card';
        
        let currentMode = 'year';
        let data = initialData;

        const render = () => {
            const displayData = data || { totalYear: 0, mesActual: 0, year: '—', mes: '—' };
            const value = currentMode === 'year' ? displayData.totalYear : displayData.mesActual;
            const badge = currentMode === 'year' ? displayData.year : (displayData.mes || '').substring(0,3);

            widget.innerHTML = `
                <div class="kb-header">
                    <span class="kb-title">Accidentes Reportados</span>
                    <span class="kb-badge bg-danger">${badge}</span>
                </div>
                <div class="ausentismo-toggles">
                    <button class="ausentismo-toggle ${currentMode==='year'?'active':''}" data-mode="year">Año</button>
                    <button class="ausentismo-toggle ${currentMode==='month'?'active':''}" data-mode="month">Mes</button>
                </div>
                <div class="kb-amount" style="text-align:center;">
                    <span>${value}</span>
                </div>
      <div style="font-size:0.72rem;color:var(--k-text-muted);text-align:center;margin-bottom:4px;">
        Accidentes de Trabajo (A.T)
      </div>
                <div class="kb-footer">
                    <div>
                        <div class="kb-label">Total Año</div>
                        <div class="kb-value kb-exec">${displayData.totalYear}</div>
                    </div>
                    <div style="text-align:right;">
                        <div class="kb-label">Mes Actual</div>
                        <div class="kb-value kb-rem">${displayData.mesActual}</div>
                    </div>
                </div>
            `;

            widget.querySelectorAll('.ausentismo-toggle').forEach(btn => {
                btn.onclick = () => {
                    currentMode = btn.dataset.mode;
                    render();
                };
            });
        };

        this.widgets.accidentes = {
            update: (newData) => { data = newData; render(); }
        };

        render();
        return widget;
    }

    /**
     * Widget de Remisiones Médicas dinámico
     */
    createRemisionesWidget(initialData) {
        const widget = document.createElement('div');
        widget.className = 'widget k-budget-card';
        
        let data = initialData;

        const render = () => {
            const displayData = data || { total: 0, mesActual: 0, month: '—' };
            
            widget.innerHTML = `
                <div class="kb-header">
                    <span class="kb-title">Remisiones a EPS</span>
                    <span class="kb-badge" style="background:#17a2b8;">TOTAL</span>
                </div>
<div class="kb-amount" style="text-align:center;">
<span>${displayData.total}</span>
                </div>
<div style="font-size:0.72rem;color:var(--k-text-muted);text-align:center;margin-bottom:4px;">
Control de remisiones y recomendaciones
                </div>
                <div class="kb-footer">
                    <div>
                        <div class="kb-label">Mes Actual</div>
                        <div class="kb-value">${displayData.mesActual}</div>
                    </div>
                    <div style="text-align:right;">
                        <div class="kb-label">Estado</div>
                        <div class="kb-value kb-exec">Al día</div>
                    </div>
                </div>
            `;
        };

        this.widgets.remisiones = {
            update: (newData) => { data = newData; render(); }
        };

        render();
        return widget;
    }

    /**
     * Widget de Inducciones (Integrado desde RecursosStats)
     */
    createInduccionesWidget(initialData) {
        const widget = document.createElement('div');
        widget.className = 'widget k-budget-card';
        
        let data = initialData;

        const render = () => {
            const displayData = data || { completadas: 0, pendientes: 0, porcentajeCompletado: 0 };
            
            widget.innerHTML = `
                <div class="kb-header">
                    <span class="kb-title">Inducciones SST</span>
                    <span class="kb-badge bg-success">${displayData.porcentajeCompletado}%</span>
                </div>
                <div class="kb-amount" style="text-align:center;">
                    <span>${displayData.completadas}</span>
                </div>
<div style="font-size:0.72rem;color:var(--k-text-muted);text-align:center;margin-bottom:4px;">
Trabajadores con inducción al día
                </div>
                <div class="kb-progress-track" style="margin-bottom: 0.5rem;">
                    <div class="kb-progress-bar" style="width: ${displayData.porcentajeCompletado}%">
    <div class="kb-shimmer"></div>
</div>
                </div>
                <div class="kb-footer">
                    <div>
                        <div class="kb-label">Completas</div>
                        <div class="kb-value kb-exec">${displayData.completadas}</div>
                    </div>
                    <div style="text-align:right;">
                        <div class="kb-label">Pendientes</div>
                        <div class="kb-value kb-rem">${displayData.pendientes}</div>
                    </div>
                </div>
            `;
        };

        this.widgets.inducciones = {
            update: (newData) => { data = newData; render(); }
        };

        render();
        return widget;
    }

    createWidget(title, value, description) {
        const widget = document.createElement('div');
        widget.className = 'widget';
        widget.innerHTML = `
            <h4>${title}</h4>
            <div class="widget-value">${value}</div>
            <div class="widget-description">${description}</div>
        `;
        return widget;
    }

    renderSubmoduleItem(name) {
        const submoduleItem = document.createElement('div');
        submoduleItem.className = 'submodule-item';
        submoduleItem.innerHTML = `
            <div class="submodule-info">
                <div class="submodule-name">${name}</div>
                <div class="submodule-meta">Gestión y registros asociados</div>
            </div>
            <button class="btn-ingresar">Ingresar</button>
        `;
        submoduleItem.querySelector('button').onclick = () => showSubmoduleContent(this.container, this.moduleName, name);
        return submoduleItem;
    }

    injectStyles() {
        const styleId = 'k-air-gestion-salud-styles-v2';
        const oldStyle = document.getElementById(styleId);
        if (oldStyle) oldStyle.remove();

        const style = document.createElement('style');
        style.id = styleId;
        style.textContent = `
            /* =========================================
               1. SISTEMA VISUAL K+AIR (OFICIAL — GESTIÓN SALUD)
               ========================================= */
            .gestion-salud-home {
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

                /* Scroll interno (mismo patrón que Recursos/Gestión Integral) */
                height: 100%;
                overflow: hidden auto;
                background: #f8f9fa;
                padding: clamp(15px, 1.8vw, 22px);
                box-sizing: border-box;
            }
            .gestion-salud-home .main-area {
                flex: 1 1 auto;
                min-height: 0;
                overflow-y: auto;
            }
            /* =========================================
               📦1130 · CARDS v2 "card dentro de card"
               El diseño ya aprobado del home de Recursos
               (📦1113): la EXTERNA lleva el tono suave y
               envuelve a la INTERNA (clara), que es la que
               lleva el diseño. El pie "Ver detalle" vive en
               la externa, abajo, sobre el tono suave.
               Todos los colores salen de los tokens del shell
               (shared/kair-design-tokens.css): no hay ningun
               color fijo, asi que el modo oscuro se invierte
               solo.
               ========================================= */
            .gestion-salud-home .kair-metric-card--v2 {
                --ksg-gap: clamp(8px, 0.85vw, 11px);
                --ksg-pad-x: clamp(15px, 1.6vw, 18px);
                /* La banda del pie: se reserva en TODAS las cards para que
                   las 3 curvas del hero strip queden alineadas. */
                --ksg-foot-h: 42px;
                padding: var(--ksg-gap) var(--ksg-gap) 0;
                min-height: clamp(200px, 17vw, 224px);
                background: var(--kair-soft);
                border-color: var(--kair-line);
                gap: 0;
            }
            /* 📦1130 · Una card SIN pie (no hay submódulo destino) reserva la
               banda del pie: su curva queda a la misma altura que las otras. */
            .gestion-salud-home .kair-metric-card--v2.kair-metric-card--sin-pie {
                padding-bottom: var(--ksg-foot-h);
            }
            .gestion-salud-home .kair-metric-card--v2 .kair-metric-inner {
                flex: 1 1 auto;
                min-height: 0;
                display: flex;
                flex-direction: column;
                background: var(--kair-card);
                border: 1px solid var(--kair-line);
                border-radius: calc(var(--kair-radius-card) - 6px);
                padding: clamp(14px, 1.5vw, 18px) var(--ksg-pad-x) clamp(12px, 1.3vw, 15px);
            }
            .gestion-salud-home .kair-metric-card--v2 .kair-metric-head {
                display: block;
            }
            .gestion-salud-home .kair-metric-card--v2 .kair-metric-value {
                display: flex;
                align-items: baseline;
                gap: 8px;
                flex-wrap: wrap;
                margin-top: clamp(9px, 1.2vw, 14px);
            }
            .gestion-salud-home .kair-metric-card--v2 .kair-metric-value small {
                color: var(--kair-text-3);
            }
            .gestion-salud-home .kair-metric-card--v2 .kair-metric-desc {
                margin: 4px 0 0;
            }
            .gestion-salud-home .kair-metric-badge {
                font: 700 11px/1 var(--kair-font-ui);
                letter-spacing: 0.2px;
                padding: 4px 8px;
                border-radius: var(--kair-radius-pill);
                background: var(--kair-green-soft);
                color: var(--kair-green-text);
                white-space: nowrap;
            }
            .gestion-salud-home .kair-metric-badge--warning {
                background: var(--kair-amber-soft);
                color: var(--kair-amber-text);
            }
            .gestion-salud-home .kair-metric-badge--danger {
                background: var(--kair-red-soft);
                color: var(--kair-red-text);
            }
            /* 📦1130 · Variante nueva: "Sin datos" NO es un 0, es gris. */
            .gestion-salud-home .kair-metric-badge--slate {
                background: var(--kair-slate-soft);
                color: var(--kair-slate);
            }
            /* La curva se pega al fondo de la card interna (margin-top:auto):
               las 3 cards alinean su curva abajo. */
            .gestion-salud-home .kair-spark {
                margin-top: auto;
                padding-top: 12px;
                color: var(--kair-mint);
            }
            .gestion-salud-home .kair-metric-card--warning .kair-spark { color: var(--kair-amber); }
            .gestion-salud-home .kair-metric-card--danger .kair-spark { color: var(--kair-red); }
            .gestion-salud-home .kair-metric-card--slate .kair-spark { color: var(--kair-slate); }
            .gestion-salud-home .kair-spark__svg {
                display: block;
                width: 100%;
                height: auto;
                overflow: visible;
            }
            .gestion-salud-home .kair-metric-foot {
                min-height: var(--ksg-foot-h);
                margin: 0 calc(var(--ksg-gap) * -1);
                padding: 11px calc(var(--ksg-gap) + var(--ksg-pad-x)) 13px;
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
            .gestion-salud-home .kair-metric-foot:hover { color: var(--kair-blue); }
            .gestion-salud-home .kair-metric-foot__arrow { transition: transform var(--kair-transition); }
            .gestion-salud-home .kair-metric-foot:hover .kair-metric-foot__arrow { transform: translateX(3px); }
            .gestion-salud-home .kair-metric-foot:focus-visible {
                outline: 2px solid var(--kair-blue);
                outline-offset: -2px;
            }
        `;
        document.head.appendChild(style);
    }

    // 📦1130 · Card KPI v2 (el diseño ya aprobado del home de Recursos 📦1113).
    // Anatomía: rótulo · valor grande + badge · bajada · curva de 12 meses ·
    // pie con la flecha al submódulo. La barra de progreso se fue: su dato
    // (el % de cumplimiento) lo carga ahora el badge de color.
    // Sin dato NO es un 0: si no hay denominador, el badge dice "Sin datos"
    // y la curva dibuja la línea de puntos.
    renderMetricCard(opts) {
        var label = opts.label;
        var valueHTML = opts.valueHTML;
        var desc = opts.desc;
        var variant = opts.variant || 'ok';
        var card = document.createElement('article');
        // 📦1130 · Una card SIN pie (no hay submódulo destino) reserva la misma
        // banda: así las 3 curvas del hero strip quedan a la misma altura.
        var pie = this.buildMetricFooter(opts);
        card.className = 'kair-metric-card kair-metric-card--v2'
            + (variant !== 'ok' ? ' kair-metric-card--' + variant : '')
            + (pie ? '' : ' kair-metric-card--sin-pie');

        var badge = opts.badgeText
            ? '<span class="kair-metric-badge kair-metric-badge--' + variant + '">' + opts.badgeText + '</span>'
            : '';

        card.innerHTML = ''
            + '<div class="kair-metric-inner">'
            + '  <span class="kair-metric-head">' + label + '</span>'
            + '  <div class="kair-metric-value">' + valueHTML + badge + '</div>'
            + '  <p class="kair-metric-desc">' + desc + '</p>'
            + this.buildSparkline(opts.series, variant, opts.sparkId)
            + '</div>'
            + pie;

        var pie = card.querySelector('[data-kair-metric-link]');
        if (pie) {
            var self = this;
            pie.onclick = function () {
                var destino = self.resolveSubmodule(opts.linkKey);
                if (destino) self.handleSubmoduleClick(destino);
            };
        }
        return card;
    }

    // 📦1130 · Curva de los últimos 12 meses. SVG nativo (design_system §5.8).
    // Sin dato no hay curva: se dibuja una línea de puntos, no un invento.
    buildSparkline(series, variant, id) {
        // Escala UNIFORME (nada de preserveAspectRatio="none": estirar el
        // dibujo deformaba el punto final). El viewBox es 200x34 y el CSS pone
        // width:100% + height:auto: la curva llena el ancho y el alto sale de la
        // proporción, sin deformar nada.
        var W = 200, H = 34, PADX = 4, PADY = 5;
        var baseY = H - PADY;
        var vals = [];
        for (var i = 0; i < 12; i++) {
            var v = Number(series && series[i]);
            vals.push(isFinite(v) && v > 0 ? v : 0);
        }
        var max = Math.max.apply(null, vals);
        var uid = 'spk-' + String(id || 'k').toLowerCase().replace(/[^a-z0-9]+/g, '-');

        if (max <= 0) {
            return '<div class="kair-spark kair-spark--empty" aria-hidden="true">'
                + '<svg viewBox="0 0 ' + W + ' ' + H + '" class="kair-spark__svg">'
                + '<line x1="0" y1="' + baseY + '" x2="' + W + '" y2="' + baseY + '" '
                + 'stroke="var(--kair-line)" stroke-width="1.5" stroke-dasharray="3 4" />'
                + '</svg></div>';
        }

        var pts = vals.map(function (v, i) {
            return {
                x: PADX + (i * (W - PADX * 2)) / 11,
                y: baseY - (v / max) * (baseY - PADY)
            };
        });

        // curva suave: control en cada punto y paso por el punto medio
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

        return '<div class="kair-spark" aria-hidden="true">'
            + '<svg viewBox="0 0 ' + W + ' ' + H + '" class="kair-spark__svg">'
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
            + '</svg></div>';
    }

    // 📦1130 · Pie de la card. Solo sale si el submódulo existe para esta
    // empresa: la lista this.submodules ya viene filtrada por rol.
    buildMetricFooter(opts) {
        var destino = this.resolveSubmodule(opts.linkKey);
        if (!destino) return '';
        return '<button type="button" class="kair-metric-foot" data-kair-metric-link="' + (opts.linkKey || '') + '">'
            + '<span>Ver detalle</span>'
            + '<span class="kair-metric-foot__arrow" aria-hidden="true">&rarr;</span>'
            + '</button>';
    }

    // 📦1130 · Busca el submódulo por una pista de texto ("evaluacion",
    // "ausentismo") dentro de la lista ya filtrada.
    resolveSubmodule(pista) {
        if (!pista) return null;
        var norm = function (s) {
            return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        };
        var k = norm(pista);
        var lista = this.submodules || [];
        for (var i = 0; i < lista.length; i++) {
            if (norm(lista[i]).indexOf(k) >= 0) return lista[i];
        }
        return null;
    }

    buildRadarTasks() {
        var stats = this.saludStats || {};
        var tareas = [];
        var examenes = stats.examenes || {};
        if ((examenes.pendientes || 0) > 0) {
            tareas.push({
                icon: '◷', bg: '#fff5e6', color: '#c28316',
                title: 'Evaluaciones médicas',
                sub: examenes.pendientes + ' exámenes pendientes',
                status: 'Pendiente', statusClass: 'kair-status-pill--warn'
            });
        }
        var seguimientos = stats.seguimientos || {};
        if ((seguimientos.pendientes || 0) > 0) {
            tareas.push({
                icon: '◷', bg: '#f0eaff', color: '#6b3fb8',
                title: 'Seguimientos de salud',
                sub: seguimientos.pendientes + ' seguimientos sin cerrar',
                status: 'Pendiente', statusClass: 'kair-status-pill--warn'
            });
        }
        var accidentes = stats.accidentes || {};
        if ((accidentes.pendientes || 0) > 0) {
            tareas.push({
                icon: '◷', bg: '#ffe9e9', color: '#a83a48',
                title: 'Investigación de accidentes',
                sub: accidentes.pendientes + ' accidentes sin investigar',
                status: 'Pendiente', statusClass: 'kair-status-pill--warn'
            });
        }
        if (tareas.length === 0) {
            tareas.push({
                icon: '✓', bg: '#e9f3ff', color: '#2057b8',
                title: 'Sistema estable',
                sub: 'Sin alertas pendientes este mes',
                status: 'Al día', statusClass: 'kair-status-pill--ok'
            });
        }
        var html = '';
        for (var i = 0; i < tareas.length && i < 3; i++) {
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
        return html;
    }

    renderChartSalud(indicadores) {
        var el = document.getElementById('kair-chart-salud');
        if (!el) return;

        // 📦758 · Barras HTML (no SVG). El `<svg>` con `preserveAspectRatio="none"` dentro de
        // una caja de alto fijo se estiraba sin conservar proporción y el texto se deformaba
        // y se montaba. Una barra es una caja: con HTML se dibuja exacta y nunca se sale.
        //
        // 📦791 — BUG: el backend (`excel-bridge.leerIndicadores`) NO devuelve `frecuencia`,
        // `severidad`, `prevalencia` ni `incidencia` como escalares: devuelve
        // `frecuenciaMensual`/`severidadMensual` (con `indiceFrecuencia`/`indiceSeveridad` por
        // mes) y `config.prevalenciaEL`/`config.incidenciaEL` (suma anual). El gráfico leía los
        // 4 campos inexistentes y `Number(undefined) || 0` daba 0.00 en las 4 barras.
        // Ahora se derivan de los datos reales (y se sigue aceptando el escalar si algún día
        // el backend lo agrega).
        var fM = Array.isArray(indicadores.frecuenciaMensual) ? indicadores.frecuenciaMensual : [];
        var sM = Array.isArray(indicadores.severidadMensual) ? indicadores.severidadMensual : [];
        var fNZ = fM.filter(function (m) { return Number(m.indiceFrecuencia) > 0; });
        var sNZ = sM.filter(function (m) { return Number(m.indiceSeveridad) > 0; });
        var cfg = indicadores.config || {};

        // Frecuencia y severidad: promedio de los meses con valor (mismo criterio que el KPI
        // del módulo 3.3.1, que promedia solo los meses no-cero).
        var frecuencia = Number(indicadores.frecuencia);
        if (!frecuencia) {
            frecuencia = fNZ.length
                ? fNZ.reduce(function (s, m) { return s + Number(m.indiceFrecuencia); }, 0) / fNZ.length
                : 0;
        }
        var severidad = Number(indicadores.severidad);
        if (!severidad) {
            severidad = sNZ.length
                ? sNZ.reduce(function (s, m) { return s + Number(m.indiceSeveridad); }, 0) / sNZ.length
                : 0;
        }

        // Prevalencia e incidencia: el backend las entrega sumadas en `config`.
        var prevalencia = Number(indicadores.prevalencia) || Number(cfg.prevalenciaEL) || 0;
        var incidencia = Number(indicadores.incidencia) || Number(cfg.incidenciaEL) || 0;

        var items = [
            { label: 'Frecuencia', value: frecuencia, color: 'var(--kair-blue, #2057b8)' },
            { label: 'Severidad', value: severidad, color: 'var(--kair-mint, #1bb888)' },
            { label: 'Prevalencia', value: prevalencia, color: 'var(--kair-amber, #e7a224)' },
            { label: 'Incidencia', value: incidencia, color: 'var(--kair-red, #da5563)' }
        ];

        var maxVal = 1;
        for (var k = 0; k < items.length; k++) { if (items[k].value > maxVal) maxVal = items[k].value; }

        var html = '<div class="kair-bar-chart">';
        for (var i = 0; i < items.length; i++) {
            var item = items[i];
            var w = Math.max(0, Math.min(100, (item.value / maxVal) * 100));
            html += '<div class="kair-bar-chart__row">'
                + '<span class="kair-bar-chart__label">' + item.label + '</span>'
                + '<span class="kair-bar-chart__track"><i class="kair-bar-chart__fill" style="width:' + w.toFixed(1) + '%;background:' + item.color + '"></i></span>'
                + '<span class="kair-bar-chart__value">' + item.value.toFixed(2) + '</span>'
                + '</div>';
        }
        html += '</div>';

        el.innerHTML = html;
    }

    renderSubmodulesGrid() {
        var grid = document.getElementById('kair-submodules-grid');
        if (!grid) return;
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

    handleSubmoduleClick(submoduleName) {
        console.log('Navegando a submódulo:', submoduleName);
        const mainCanvas = document.querySelector('.main-canvas');
        if (mainCanvas && typeof window.showSubmoduleContent === 'function') {
            window.showSubmoduleContent(mainCanvas, this.moduleName, submoduleName);
        } else {
            alert('Navegando a ' + submoduleName);
        }
    }

    async renderMainArea(container) {
        // 📦754 · Renderizar contenido premium del módulo Gestión de la Salud.
        container.innerHTML = '';

        const stats = this.saludStats || {};
        const inducciones = stats.inducciones || { totalTrabajadores: 0, totalInducciones: 0, completadas: 0, pendientes: 0, porcentajeCompletado: 0 };
        const ausentismo = stats.ausentismo || { diasPerdidos: 0, totalTrabajadores: 0, tasaAusentismo: 0 };
        const examenes = stats.examenes || { totalExamenes: 0, realizados: 0, pendientes: 0 };
        const seguimientos = stats.seguimientos || { total: 0, completados: 0, pendientes: 0 };
        const accidentes = stats.accidentes || { total: 0, investigados: 0, pendientes: 0 };
        const indicadores = stats.indicadores || { frecuencia: 0, severidad: 0, prevalencia: 0, incidencia: 0 };

        // 📦754 · cumplimientoGeneral: score compuesto del módulo.
        const cumplimientoInducciones = inducciones.totalTrabajadores > 0 ? inducciones.porcentajeCompletado : null;
        const cumplimientoExamenes = examenes.totalExamenes > 0 ? Math.round(((examenes.realizados || 0) / examenes.totalExamenes) * 100) : null;
        const cumplimientoSeguimientos = seguimientos.total > 0 ? Math.round(((seguimientos.completados || 0) / seguimientos.total) * 100) : null;
        const accidentesOk = accidentes.total === 0 ? 100 : (accidentes.investigados >= accidentes.total ? 100 : 0);
        const tasaAusentismoBaja = ausentismo.totalTrabajadores > 0 ? Math.max(0, 100 - Math.round(ausentismo.tasaAusentismo || 0)) : null;
        const compGeneralArr = [cumplimientoInducciones, cumplimientoExamenes, cumplimientoSeguimientos, accidentesOk, tasaAusentismoBaja].filter(function (v) { return v !== null; });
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
        const tareasPendientes = (inducciones.pendientes || 0) +
            (examenes.pendientes || 0) +
            (seguimientos.pendientes || 0) +
            (accidentes.pendientes || 0);
        hero.innerHTML = ''
            + '<div class="kair-hero-eyebrow">Estado general</div>'
            + '<h2>' + heroMsg + '</h2>'
            + '<p class="kair-hero-msg">Hay ' + tareasPendientes + ' actividades que necesitan atención este mes.</p>'
            + '<div class="kair-hero-score">' + cumplimientoGeneral + '%<span>cumplimiento</span></div>';
        health.appendChild(hero);

        const induccionesPct = cumplimientoInducciones || 0;
        const examenesPct = cumplimientoExamenes || 0;
        const seguimientosPct = cumplimientoSeguimientos || 0;

        /* 📦1130 · Cada card: badge con lo que falta + curva de 12 meses + pie.
           El denominador en 0 es "sin datos": el badge lo dice y la curva
           dibuja la línea de puntos (nunca un 0 inventado). */
        const totalInducciones = (inducciones.totalTrabajadores || 0);
        const pendInducciones = Math.max(0, totalInducciones - (inducciones.completadas || 0));
        health.appendChild(this.renderMetricCard({
            label: 'Inducciones',
            valueHTML: (inducciones.completadas || 0) + ' <small style="font:500 15px DM Sans;color:var(--kair-text-3)">/ ' + totalInducciones + '</small>',
            desc: 'Personal con inducción al día',
            badgeText: totalInducciones === 0 ? 'Sin datos' : (pendInducciones > 0 ? pendInducciones + ' pendientes' : 'Al día'),
            variant: totalInducciones === 0 ? 'slate' : (induccionesPct >= 70 ? 'ok' : induccionesPct >= 40 ? 'warning' : 'danger'),
            series: (inducciones && inducciones.mensual) || [],
            sparkId: 'inducciones',
            linkKey: 'inducci'
        }));
        const totalExamenes = (examenes.totalExamenes || 0);
        const pendExamenes = Math.max(0, totalExamenes - (examenes.realizados || 0));
        health.appendChild(this.renderMetricCard({
            label: 'Evaluaciones médicas',
            valueHTML: (examenes.realizados || 0) + ' <small style="font:500 15px DM Sans;color:var(--kair-text-3)">/ ' + totalExamenes + '</small>',
            desc: 'Exámenes realizados',
            badgeText: totalExamenes === 0 ? 'Sin datos' : (pendExamenes > 0 ? pendExamenes + ' pendientes' : 'Al día'),
            variant: totalExamenes === 0 ? 'slate' : (examenesPct >= 70 ? 'ok' : examenesPct >= 40 ? 'warning' : 'danger'),
            series: examenes.mensual || [],
            sparkId: 'examenes',
            linkKey: 'evaluacion'
        }));
        const totalSeguimientos = (seguimientos.total || 0);
        // 📦1130 · El badge usa el conteo real de casos abiertos.
        const pendSeguimientos = (seguimientos.pendientes || 0);
        health.appendChild(this.renderMetricCard({
            label: 'Seguimientos',
            valueHTML: (seguimientos.completados || 0) + ' <small style="font:500 15px DM Sans;color:var(--kair-text-3)">/ ' + totalSeguimientos + '</small>',
            desc: 'Seguimientos completados',
            badgeText: totalSeguimientos === 0 ? 'Sin datos' : (pendSeguimientos > 0 ? pendSeguimientos + ' pendientes' : 'Al día'),
            variant: totalSeguimientos === 0 ? 'slate' : (seguimientosPct >= 70 ? 'ok' : seguimientosPct >= 40 ? 'warning' : 'danger'),
            series: seguimientos.mensual || [],
            sparkId: 'seguimientos',
            linkKey: 'ausentismo'
        }));
        container.appendChild(health);

        // 2) CONTENT GRID: chart + radar
        const content = document.createElement('section');
        content.className = 'kair-content';

        const chartCard = document.createElement('article');
        chartCard.className = 'kair-card';
        chartCard.innerHTML = ''
            + '<div class="kair-row-title">'
            + '  <div>'
            + '    <h3>Indicadores de Salud</h3>'
            + '    <div class="kair-card-hint">Frecuencia · Severidad · Prevalencia · Incidencia</div>'
            + '  </div>'
            + '</div>'
            + '<div class="kair-chart kair-chart--flow" id="kair-chart-salud"></div>';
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

        this.renderChartSalud(indicadores);
        this.renderSubmodulesGrid();
    }


}

// Hacer la clase disponible globalmente
window.GestionSaludHome = GestionSaludHome;
