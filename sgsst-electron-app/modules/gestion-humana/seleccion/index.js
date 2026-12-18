// modules/gestion-humana/seleccion/index.js
// 📦1152 · ST-09 · Vista "Selección" — el SEGUIMIENTO DE PROCESOS DE SELECCIÓN.
//
// Esta vista implementa el cap. 6 de la especificación ST-09 ("Seguimiento de
// Selección", Equipo Producto & UX, 2-dic-2026):
//   · 6.1  Estructura de la pestaña (KPI strip + toolbar + contenido)
//   · 6.2  KPI strip de 4 tarjetas con las fórmulas del cap. 7.3
//   · 6.3  Vista Tabla (10 columnas, orden, paginación, estados)
//   · 6.4  Vista Expediente (maestro-detalle, línea de tiempo, acciones)
//   · 6.5  Vista Tablero (Fase 3: 6 columnas, arrastrar = registrar avance)
//   · 6.6  Estados de la interfaz (skeleton, vacío, sin resultados, error)
//   · 6.7  Responsive (>=1024 / 640-1023 / <640)
//   · 6.8  Dados de baja con motivo, autor y fecha (📦1153 · fuera de ST-09)
//
// REGLA DE ORO (cap. 1): Tabla, Expediente, Tablero y KPIs son vistas del
// MISMO dataset. Ninguna vista calcula ni guarda estado propio: toda
// mutación pasa por los canales IPC del cap. 5.
//
// El dataset NO es la tabla `contrataciones` (ese es el pipeline de ingreso,
// que vive en la pestaña Contratación): es `sel_aspirantes`, que modela la
// hoja "PROCESO DE SELECCION" tal como la describe el cap. 4.


// 📦1157 · Los nombres de los meses del calendario propio y los dos SVG del
// desplegable (chevron e icono de fecha): los mismos de ausentismo,
// capacitaciones e inducciones.
var SELG_MESES_F = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
var SELG_CHEVRON = '<svg class="selg-dd__chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>';
var SELG_ICO_CAL = '<svg class="selg-dd__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>';
// 📦1216 · El icono del desplegable de hora (mismo reloj que las actas).
var SELG_ICO_RELOJ = '<svg class="selg-dd__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>';

// 📦1210 · El flujo del proceso: 6 etapas. El paso 2 es PROGRAMAR LA
// ENTREVISTA (la etapa "Por contactar" dejo de existir: decision del
// owner, 16-dic-2026). Tablero, tabla, modal y expediente usan ESTA lista.
var ETAPAS_FLUJO = ['memo', 'entrevista', 'pruebas', 'apto', 'examenes', 'contratacion'];

// 📦1175 · La AYUDA de cada criterio: qué mide, qué espera y qué pasa
// si el dato no viene. Es emergente (un "?" que despliega el texto
// debajo del campo), no una sección permanente: el modal es largo y
// el que diligencia necesita la explicación EN EL MOMENTO.
var SELG_AYUDA = {
  perfil: 'El informe trae tres lecturas de la misma persona: personal (cómo es por fuera), laboral (cómo se comporta trabajando) y combinado (la mezcla de las dos). Los criterios se comparan contra el perfil que elegís acá; para los procesos de selección lo usual es laboral.',
  d: 'decide y empuja: iniciativa, carácter, ganas de imponer',
  i: 'se comunica y persuada: sociable, entusiasmo, cuánto habla',
  s: 'estabilidad y convivencia: aguanta la presión, no genera conflicto',
  c: 'rigor y detalle: cumple el procedimiento, revisa, no se salta nada',
  anclas: 'Son los contextos que el proveedor evalúa (por ejemplo Servicio-Dedicación o Dirección General). Exigís que en ese contexto el candidato llegue al nivel que elegiste. Si el informe NO trae esa ancla, el criterio queda SIN DATO: no cuenta como incumplimiento y queda para que lo revises vos.',
  domreq: 'Las dimensiones que DEBEN salir como las más altas del informe. Por ejemplo S, C (sereno y metódico). Si el informe trae otras dominantes, el criterio no se cumple.',
  domexc: 'Las dimensiones que NO pueden salir como las más altas. Por ejemplo D (que no sea el que domine el grupo).',
  patron: 'El estilo de trabajo que describe el informe (por ejemplo Perfeccionista o Promotor). Se escribe tal como aparece en el informe.',
  nota: 'Queda guardado con la versión del perfil, para poder auditar después por qué se exigieron estos criterios. No afecta la evaluación.'
};

class SeleccionComponent {

  constructor(container, companyName, moduleName, submoduleName, onBack) {
    this.container = container;
    this.companyName = companyName;
    this.moduleName = moduleName;
    this.submoduleName = submoduleName;
    this.onBack = onBack;

    // Dataset (viene del main; el renderer no guarda estado del proceso).
    this.aspirantes = [];
    // 📦1153 · Los dados de baja llegan aparte: no entran en la tabla, el tablero
    // ni los KPIs hasta que se restauran.
    this.bajas = [];
    this.motivosBaja = [];
    // 📦1174 · Las listas de la prueba psicotécnica las manda el main.
    this.perfilesDisc = [];
    this.nivelesAncla = [];
    this.verBajas = false;
    this.kpis = { aspirantesMes: 0, pruebasPendientes: 0, examenesPorCoordinar: 0, contratados: 0 };
    this.eventosResumen = { proximos7dias: 0, vencidos: 0 };
    this.periodos = [];
    this.periodo = null;

    // Filtros de la vista (cap. 6.3).
    this.filtros = { busqueda: '', cargo: '', estado: '', columna: 'fechaInicio', direccion: 'desc' };
    this.pagina = 1;
    this.paginacion = 25;
    this.debounceMs = 260;
    this.lente = 'tabla';
    this.seleccionado = null;
    this._filaOrigen = null;
    this._timerBusqueda = null;
    this._cargando = false;
  }

  // ═══════════════════════════════════════════════════════════════════
  // RENDER
  // ═══════════════════════════════════════════════════════════════════

  async render() {
    var self = this;
    this._lenteRecordada();
    if (!this._html) this._html = await this._fetchHtml();
    this.container.innerHTML = this._html;

    // 📦1157 · Los desplegables propios se enganchan después de pintar el HTML.
    this._initSelgPickers(this.container);
    this._wireToolbar();
    this._wireTeclado();

    // Estado de carga (cap. 6.6): skeleton de la toolbar y 5 filas.
    this._pintarSkeleton();
    await this._cargar();

    if (self.lente === 'tablero') self._cambiarLente('tablero');
  }

  async _fetchHtml() {
    try {
      var r = await fetch('modules/gestion-humana/seleccion/index.html?v=GH-20261218-sel1226');
      if (r.ok) return await r.text();
    } catch (e) { console.warn('[Seleccion] fetch HTML falló, usando fallback inline:', e.message); }
    // Fallback inline: los MISMOS contenedores que el archivo HTML declara
    // (el test verifica que los dos coincidan en los ids que la vista usa).
    return '<div class="selg-wrap" id="selg-wrap">' +
      '<div class="selg-kpis gh-cards" id="selg-kpis" role="group" aria-label="Indicadores del seguimiento"></div>' +
      '<div class="selg-toolbar" id="selg-toolbar">' +
        '<div class="selg-seg" role="tablist" aria-label="Vista del seguimiento">' +
          '<button type="button" role="tab" class="selg-seg__btn is-on" data-selg-lente="tabla" aria-selected="true">Tabla</button>' +
          '<button type="button" role="tab" class="selg-seg__btn" data-selg-lente="tablero" aria-selected="false">Tablero</button>' +
        '</div>' +
        '<label class="selg-search"><input type="search" id="selg-buscar" aria-label="Buscar en el seguimiento" />' +
          '<button type="button" class="selg-search__x" id="selg-buscar-x" aria-label="Limpiar la búsqueda" hidden>&times;</button></label>' +
        '<div class="selg-dd selg-dd--filtro" data-selg-dd="selg-periodo">' +
          '<button type="button" class="selg-dd__toggle" aria-haspopup="listbox" aria-expanded="false" aria-label="Filtrar por período">' +
            '<span class="selg-dd__value">Todos los periodos</span>' + SELG_CHEVRON +
          '</button>' +
          '<div class="selg-dd__menu" hidden></div>' +
        '</div>' +
        '<select id="selg-periodo" class="selg-dd__native" aria-label="Filtrar por período"></select>' +
        '<div class="selg-dd selg-dd--filtro" data-selg-dd="selg-cargo">' +
          '<button type="button" class="selg-dd__toggle" aria-haspopup="listbox" aria-expanded="false" aria-label="Filtrar por cargo">' +
            '<span class="selg-dd__value">Todos los cargos</span>' + SELG_CHEVRON +
          '</button>' +
          '<div class="selg-dd__menu" hidden></div>' +
        '</div>' +
        '<select id="selg-cargo" class="selg-dd__native" aria-label="Filtrar por cargo"></select>' +
        '<div class="selg-dd selg-dd--filtro" data-selg-dd="selg-estado">' +
          '<button type="button" class="selg-dd__toggle" aria-haspopup="listbox" aria-expanded="false" aria-label="Filtrar por estado">' +
            '<span class="selg-dd__value">Todos</span>' + SELG_CHEVRON +
          '</button>' +
          '<div class="selg-dd__menu" hidden></div>' +
        '</div>' +
        '<select id="selg-estado" class="selg-dd__native" aria-label="Filtrar por estado"><option value="">Todos</option><option value="en_proceso">En proceso</option><option value="contratados">Contratados</option><option value="no_continua">No continúa</option></select>' +
        '<button type="button" class="selg-btn selg-btn--ghost" id="selg-bajas" aria-pressed="false">Dados de baja (0)</button>' +
        '<button type="button" class="selg-btn selg-btn--ghost" id="selg-exportar">Exportar</button>' +
        '<button type="button" class="selg-btn selg-btn--ghost" id="selg-importar">Importar hoja</button>' +
        // 📦1175 · Los parametros de aceptacion (emergente: el modal solo
        // aparece cuando el usuario los pide).
        '<button type="button" class="selg-btn selg-btn--ghost" id="selg-perfil" ' +
          'title="Criterios con los que la app propone el veredicto">Parámetros de aceptación</button>' +
        '<button type="button" class="selg-btn selg-btn--primary" id="selg-nuevo">+ Nuevo aspirante</button>' +
      '</div>' +
      '<section class="selg-panel" id="selg-panel-tabla" data-selg-panel="tabla">' +
        '<div class="selg-tablewrap" tabindex="0"><table class="selg-table"><thead><tr>' +
          '<th scope="col" data-selg-sort="nombre">Aspirante</th>' +
          '<th scope="col" data-selg-sort="cedula">Cédula</th>' +
          '<th scope="col">Celular</th>' +
          '<th scope="col" data-selg-sort="cargo">Cargo</th>' +
          '<th scope="col" data-selg-sort="fechaInicio">Inicio</th>' +
          '<th scope="col">Avance</th>' +
          '<th scope="col" data-selg-sort="apto">Apto</th>' +
          '<th scope="col" data-selg-sort="estado">Estado</th>' +
          '<th scope="col">Observación</th>' +
          '<th scope="col"><span class="selg-sr">Acciones</span></th>' +
        '</tr></thead><tbody id="selg-tbody"></tbody></table></div>' +
        '<div class="selg-foot"><span id="selg-conteo"></span>' +
          '<span class="selg-foot__leyenda">Avance (6 pasos): ✓ verde = hecho · azul = paso actual · azul claro = agendado · gris = pendiente</span>' +
          '<span id="selg-paginacion"></span></div>' +
      '</section>' +
      '<section class="selg-panel" id="selg-panel-tablero" data-selg-panel="tablero" hidden>' +
        '<div class="selg-board" id="selg-board"></div>' +
        '<p class="selg-board__hint">Arrastra una tarjeta a otra columna para marcar como hecho su paso actual con la fecha de hoy: el proceso avanza al paso siguiente.</p>' +
      '</section>' +
      '<div class="selg-estado" id="selg-vacio" hidden></div>' +
      '<div class="selg-estado" id="selg-sinresultados" hidden></div>' +
      '<div class="selg-estado selg-estado--error" id="selg-error" hidden></div>' +
      '</div>';
  }

  // ═══════════════════════════════════════════════════════════════════
  // DATOS (cap. 5 · elRenderer NO calcula estado del proceso)
  // ═══════════════════════════════════════════════════════════════════

  async _cargar(opciones) {
    var op = opciones || {};
    this._cargando = true;
    this._mostrarError(null);
    try {
      var payload = { empresaId: this.companyName };
      if (this.periodo) payload.periodo = this.periodo;
      if (op.eventosDe) payload.incluirEventosDe = op.eventosDe;
      var r = await window.electronAPI.selGetSeguimiento(payload);
      if (!r || !r.success) {
        this._cargando = false;
        this._ocultarSkeleton();
        this._mostrarError((r && r.error && r.error.message) || 'No se pudo leer el seguimiento.');
        return null;
      }
      var d = r.data || {};
      this.aspirantes = d.aspirantes || [];
      this.bajas = d.bajas || [];
      this.motivosBaja = d.motivosBaja || [];
      this.perfilesDisc = d.perfilesDisc || [];
      this.nivelesAncla = d.nivelesAncla || [];
      this.kpis = d.kpis || this.kpis;
      this.eventosResumen = d.eventosResumen || this.eventosResumen;
      this.periodos = d.periodos || [];
      if (!this.periodo || op.recalcularPeriodo) this.periodo = d.periodoActivo || null;
      if (op.eventosDe) this._eventos = d.eventos || [];
      this._cargando = false;
      this._ocultarSkeleton();
      this._renderTodo();
      return d;
    } catch (e) {
      this._cargando = false;
      this._ocultarSkeleton();
      this._mostrarError(e.message || 'Error de comunicación con el módulo.');
      return null;
    }
  }

  _renderTodo() {
    this._renderKpis();
    this._renderOpcionesFiltros();
    this._actualizarBotonBajas();
    this._renderTabla();
    this._renderTablero();
    this._renderEstados();
  }

  // ═══════════════════════════════════════════════════════════════════
  // KPIs (cap. 6.2 y 7.3 · los números los calcula el main)
  // ═══════════════════════════════════════════════════════════════════

  // 📦1156 · Las 4 tarjetas del cap. 6.2 se pintan con el RENDERER COMPARTIDO
  // del módulo (window.GHKpiCards): la MISMA estructura de las cards del
  // Dashboard (card dentro de card, rótulo, valor + chip, bajada, curva y el
  // pie que es el botón). Los números siguen viniendo del main.
  _renderKpis() {
    var bar = this.container.querySelector('#selg-kpis');
    if (!bar || !window.GHKpiCards) return;
    var self = this;
    window.GHKpiCards.render(bar, this._cardsKpis(), function (vista) {
      // El pie es el botón: aplica el filtro de la card (el de "Aspirantes"
      // no tiene) y baja a la tabla, que es la sección que explica el número.
      self._kpiClic(vista);
      if (self.lente !== 'tabla') self._cambiarLente('tabla');
      window.GHKpiCards.irA(self.container, '#selg-panel-tabla');
    });
  }

  // 📦1156 · Los 4 ítems del renderer compartido. El rótulo es el del cap. 6.2,
  // el valor lo calcula el main y el chip se deriva del dato (nunca se inventa).
  _cardsKpis() {
    var k = this.kpis || {};
    var H = window.GHKpiCards;
    var f = H.fmt;
    var mes = this.periodo && this.periodo !== 'todos' ? this._mesEnPalabras(this.periodo) : 'Todos los periodos';
    var nAsp = k.aspirantesMes || 0;
    var nPruebas = k.pruebasPendientes || 0;
    var nExamenes = k.examenesPorCoordinar || 0;
    var nContratados = k.contratados || 0;

    // La ventana de 12 meses la cuenta el helper (una sola vez en el módulo):
    // los iniciados por el MES DEL PROCESO (📦1207 · la pestaña del archivo;
    // si no hay, el mes de su fecha de inicio) y los contratados por la fecha
    // en que se decidió el apto (de ahí sale `aptoEstado`). El que no tenga
    // esa fecha no entra en la curva, y sin dato la curva dibuja la línea de
    // puntos: nunca un 0 inventado.
    var iniciados = H.serie12Meses(this.aspirantes, function (a) {
      return a.periodo || a.fechaInicio;
    });
    var contratados = H.serie12Meses(this.aspirantes.filter(function (a) {
      return a.aptoEstado === 'contratado';
    }), function (a) { return a.etapas && a.etapas.apto ? a.etapas.apto.fecha : null; });

    var en12 = iniciados.reduce(function (n, v) { return n + v; }, 0);
    // 📦1211 · El chip dice las pruebas REALIZADAS del periodo (el dato), no
    // "aspirantes - pendientes": esa resta contaba como hechas a los procesos
    // cerrados que jamas marcaron la prueba.
    var realizadas = this._pruebasRealizadas();
    var pct = nAsp > 0 ? Math.round((nContratados / nAsp) * 100) : 0;

    return [
      {
        clave: 'aspirantes',
        sparkH: 12,
        label: 'Aspirantes del mes',
        value: nAsp,
        chipTone: nAsp > 0 ? 'blue' : 'slate',
        chipTexto: nAsp > 0 ? f(en12) + ' en 12 meses' : 'Sin aspirantes',
        sub: 'Iniciados · ' + mes,
        serie: iniciados,
        pieTexto: 'Ver la tabla',
        vista: 'aspirantes'
      },
      {
        clave: 'pruebas',
        sparkH: 12,
        label: 'Pruebas pendientes',
        value: nPruebas,
        chipTone: nPruebas > 0 ? 'warn' : 'ok',
        chipTexto: nPruebas > 0 ? f(realizadas) + ' realizadas' : 'Al día',
        sub: 'Sin resultado de pruebas',
        // El estado de hoy no tiene histórico guardado: sin curva.
        serie: [],
        pieTexto: this.filtros.pruebas ? 'Quitar el filtro' : 'Filtrar pruebas',
        vista: 'pruebas'
      },
      {
        clave: 'examenes',
        sparkH: 12,
        label: 'Exámenes por coordinar',
        value: nExamenes,
        chipTone: nExamenes > 0 ? 'warn' : 'ok',
        chipTexto: this._chipExamenes(),
        sub: 'Programados según observación',
        serie: [],
        pieTexto: this.filtros.examenes ? 'Quitar el filtro' : 'Filtrar exámenes',
        vista: 'examenes'
      },
      {
        clave: 'contratados',
        sparkH: 12,
        label: 'Contratados',
        value: nContratados,
        chipTone: pct >= 50 ? 'ok' : (pct > 0 ? 'warn' : 'slate'),
        chipTexto: nAsp > 0 ? f(pct) + '% del periodo' : 'Sin aspirantes',
        sub: 'Apto CONTRATADO · ' + mes,
        serie: contratados,
        pieTexto: this.filtros.estado === 'contratados' ? 'Quitar el filtro' : 'Filtrar contratados',
        vista: 'contratados'
      }
    ];
  }

  // 📦1211 · Los aspirantes del PERIODO activo: el mismo corte que usa el main
  // para calcular los KPIs y que usa la tabla al filtrar por periodo. "todos"
  // o sin periodo = toda la empresa.
  _aspirantesDelPeriodo() {
    var lista = this.aspirantes || [];
    if (!this.periodo || this.periodo === 'todos') return lista;
    var per = this.periodo;
    var self = this;
    return lista.filter(function (a) {
      return self._periodoDe(a) === per;
    });
  }

  // 📦1211 · Las pruebas REALIZADAS del periodo: se cuenta la etapa en
  // "realizado" tal como la devuelve el main (incluye la derivada del informe
  // psicotecnico). Los "no continua" quedan fuera, igual que en el KPI.
  _pruebasRealizadas() {
    return this._aspirantesDelPeriodo().filter(function (a) {
      if (a.noContinua) return false;
      var pr = a.etapas && a.etapas.pruebas;
      return pr && pr.estado === 'realizado';
    }).length;
  }

  // 📦1211 · El chip de "Examenes por coordinar" muestra la fecha del primer
  // examen PROGRAMADO del PERIODO activo y de un proceso ABIERTO (el mismo
  // criterio del KPI y del filtro). Antes recorria todos los aspirantes de la
  // empresa: en Diciembre (0 examenes) enseñaba el "01-12" de los candidatos
  // de Noviembre, y un proceso cerrado ya no tiene nada que coordinar.
  _chipExamenes() {
    var fechas = [];
    this._aspirantesDelPeriodo().forEach(function (a) {
      if (a.noContinua || a.procesoCerrado) return;
      if (a.aptoEstado !== 'contratado') return;
      var ex = a.etapas && a.etapas.examenes;
      if (ex && ex.estado === 'programado' && ex.fecha) fechas.push(ex.fecha);
    });
    if (!fechas.length) return 'Al día';
    fechas.sort();
    var partes = fechas[0].split('-');
    return partes[2] + '-' + partes[1];
  }

  // Clic en un KPI = aplicar el filtro asociado (cap. 6.1 punto 3).
  _kpiClic(clave) {
    if (clave === 'pruebas') {
      this.filtros.pruebas = !this.filtros.pruebas;
      this._avisarFiltro(this.filtros.pruebas ? 'Mostrando solo los que tienen pruebas pendientes.' : 'Filtro de pruebas quitado.');
    } else if (clave === 'examenes') {
      this.filtros.examenes = !this.filtros.examenes;
      this._avisarFiltro(this.filtros.examenes ? 'Mostrando solo los que tienen exámenes por coordinar.' : 'Filtro de exámenes quitado.');
    } else if (clave === 'contratados') {
      this.filtros.estado = this.filtros.estado === 'contratados' ? '' : 'contratados';
      var sel = this.container.querySelector('#selg-estado');
      if (sel) sel.value = this.filtros.estado;
      // 📦1157 · El valor cambió por fuera del desplegable: el botón lo muestra.
      this._syncSelgPickers();
      this._avisarFiltro(this.filtros.estado ? 'Mostrando solo los contratados.' : 'Filtro de estado quitado.');
    } else {
      return;
    }
    this.pagina = 1;
    this._renderTabla();
    // 📦1225 · El tablero tambien se repinta: en modo tablero el filtro tiene
    // que verse igual que en la tabla.
    this._renderTablero();
    this._renderEstados();
    // 📦1156 · El pie de la card dice lo que hace el clic: se repinta la tira
    // para que pase de "Filtrar ..." a "Quitar el filtro".
    this._renderKpis();
  }

  _avisarFiltro(msg) {
    if (this._toast && this._toast.info) this._toast.info(msg);
  }

  // ═══════════════════════════════════════════════════════════════════
  // FILTROS Y ORDEN (cap. 6.3)
  // ═══════════════════════════════════════════════════════════════════

  // 📦1207 · El periodo de un Aspirante: el mes del PROCESO, que da la
  // PESTANA del archivo (columna PERIODO). Si no hay, se usa el mes de su
  // fecha de inicio (trampa 441: el mes del proceso NO es el mes de la
  // fecha de inicio).
  _periodoDe(a) {
    var p = String((a && a.periodo) || '').trim();
    if (/^\d{4}-\d{2}$/.test(p)) return p;
    var f = String((a && a.fechaInicio) || '');
    if (/^\d{4}-\d{2}/.test(f)) return f.substring(0, 7);
    return '';
  }

  _mesEnPalabras(periodo) {
    var meses = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
      'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
    var p = String(periodo).split('-');
    var m = parseInt(p[1], 10);
    return (meses[m - 1] || periodo) + ' ' + (p[0] || '');
  }

  _renderOpcionesFiltros() {
    var self = this;
    var per = this.container.querySelector('#selg-periodo');
    if (per) {
      var actual = this.periodo || '';
      per.innerHTML = '<option value="">Todos los periodos</option>' +
        this.periodos.map(function (p) {
          var sel = (p === actual) ? ' selected' : '';
          return '<option value="' + self._escHtml(p) + '"' + sel + '>' +
            self._escHtml(self._mesEnPalabras(p)) + '</option>';
        }).join('');
      if (actual && this.periodos.indexOf(actual) < 0) {
        per.innerHTML += '<option value="' + self._escHtml(actual) + '" selected>' +
          self._escHtml(self._mesEnPalabras(actual)) + '</option>';
      }
    }
    var cargo = this.container.querySelector('#selg-cargo');
    if (cargo) {
      var cargos = {};
      this.aspirantes.forEach(function (a) { if (a.cargo) cargos[a.cargo] = true; });
      var lista = Object.keys(cargos).sort();
      var sel2 = this.filtros.cargo || '';
      cargo.innerHTML = '<option value="">Todos los cargos</option>' +
        lista.map(function (c) {
          return '<option value="' + self._escHtml(c) + '"' + (c === sel2 ? ' selected' : '') + '>' +
            self._escHtml(c) + '</option>';
        }).join('');
    }
    // 📦1157 · Las opciones se repintaron por código: el botón tiene que
    // mostrar lo que quedó seleccionado (si no, el botón y el filtro dicen
    // dos cosas distintas).
    this._syncSelgPickers();
  }

  // La lista que ve el usuario: dataset + filtros de la vista.
  _visibles() {
    var f = this.filtros;
    // 📦1153 · En "Dados de baja" la lista sale de las bajas.
    if (this.verBajas) return this._visiblesBajas();
    var lista = this.aspirantes.slice();
    if (this.periodo && this.periodo !== 'todos') {
      lista = lista.filter(function (a) {
        return this._periodoDe(a) === this.periodo;
      }, this);
    }
    if (f.cargo) {
      lista = lista.filter(function (a) { return (a.cargo || '') === f.cargo; });
    }
    if (f.estado === 'contratados') {
      lista = lista.filter(function (a) { return a.aptoEstado === 'contratado'; });
    } else if (f.estado === 'en_proceso') {
      lista = lista.filter(function (a) {
        var ct = a.etapas && a.etapas.contratacion;
        // 📦1210 · Un proceso cerrado (APTO CONTRATADO sin nada en marcha)
        // ya no esta en proceso.
        return !(a.procesoCerrado || (ct && ct.estado === 'realizado'));
      });
    } else if (f.estado === 'no_continua') {
      // 📦1174 · Los procesos cerrados siguen en la base: se filtran aparte.
      lista = lista.filter(function (a) { return !!a.noContinua; });
    }
    if (f.pruebas) {
      lista = lista.filter(function (a) {
        // 📦1210 · El mismo criterio del KPI: un proceso cerrado ya termino
        // y no tiene ninguna prueba pendiente.
        return !a.procesoCerrado &&
          (!a.etapas || !a.etapas.pruebas || a.etapas.pruebas.estado !== 'realizado');
      });
    }
    if (f.examenes) {
      lista = lista.filter(function (a) {
        var ex = a.etapas && a.etapas.examenes;
        // 📦1210 · El mismo criterio del KPI: un proceso cerrado ya termino
        // y no tiene ningun examen por coordinar.
        return !a.procesoCerrado && a.aptoEstado === 'contratado' &&
          (!ex || ex.estado !== 'realizado');
      });
    }
    if (f.busqueda) {
      var q = f.busqueda.trim().toLowerCase();
      if (q) {
        lista = lista.filter(function (a) {
          return (a.nombre || '').toLowerCase().indexOf(q) >= 0 ||
            (a.cedula || '').indexOf(q) >= 0 ||
            (a.correo || '').toLowerCase().indexOf(q) >= 0 ||
            (a.celular || '').indexOf(q) >= 0;
        });
      }
    }
    return this._ordenar(lista);
  }

  // 📦1153 · Las bajas de la empresa, filtradas por cargo y búsqueda. El periodo
  // NO aplica: una baja de otro mes tiene que seguir siendo visible. La más
  // reciente primero.
  _visiblesBajas() {
    var f = this.filtros;
    var lista = (this.bajas || []).slice();
    if (f.cargo) {
      lista = lista.filter(function (a) { return (a.cargo || '') === f.cargo; });
    }
    if (f.busqueda) {
      var q = f.busqueda.trim().toLowerCase();
      if (q) {
        lista = lista.filter(function (a) {
          return (a.nombre || '').toLowerCase().indexOf(q) >= 0 ||
            (a.cedula || '').indexOf(q) >= 0 ||
            (a.correo || '').toLowerCase().indexOf(q) >= 0 ||
            (a.celular || '').indexOf(q) >= 0;
        });
      }
    }
    return lista.sort(function (x, y) {
      return String(y.eliminadoEn || '').localeCompare(String(x.eliminadoEn || ''));
    });
  }

  _ordenar(lista) {
    var f = this.filtros;
    var col = f.columna || 'fechaInicio';
    var desc = f.direccion !== 'asc';
    var valor = function (a) {
      switch (col) {
        case 'nombre': return a.nombre || '';
        case 'cedula': return a.cedula || '';
        case 'cargo': return a.cargo || '';
        case 'apto': return a.aptoEstado === 'contratado' ? 'zzz-contratado'
          : (a.aptoPuntaje == null ? '' : ('000000000' + a.aptoPuntaje).slice(-9));
        case 'estado': return a.proximoContacto || '';
        default: return a.fechaInicio || '';
      }
    };
    return lista.slice().sort(function (x, y) {
      var va = valor(x), vb = valor(y);
      var cmp;
      if (col === 'apto' || col === 'cedula' || col === 'fechaInicio' || col === 'estado') {
        cmp = String(va).localeCompare(String(vb), 'es', { numeric: true });
      } else {
        cmp = String(va).localeCompare(String(vb), 'es');
      }
      if (cmp === 0) cmp = String(x.nombre || '').localeCompare(String(y.nombre || ''), 'es');
      return desc ? -cmp : cmp;
    });
  }

  // ═══════════════════════════════════════════════════════════════════
  // VISTA TABLA (cap. 6.3)
  // ═══════════════════════════════════════════════════════════════════

  _renderTabla() {
    var self = this;
    var tbody = this.container.querySelector('#selg-tbody');
    if (!tbody) return;
    var lista = this._visibles();
    this._visiblesCache = lista;

    var total = lista.length;
    var paginas = Math.max(1, Math.ceil(total / this.paginacion));
    if (this.pagina > paginas) this.pagina = paginas;
    var desde = (this.pagina - 1) * this.paginacion;
    var pagina = lista.slice(desde, desde + this.paginacion);

    tbody.innerHTML = pagina.map(function (a) { return self._fila(a); }).join('');

    tbody.querySelectorAll('tr[data-id]').forEach(function (tr) {
      tr.addEventListener('click', function (e) {
        if (e.target.closest('[data-selg-accion]')) return;
        self._abrirExpediente(tr.getAttribute('data-id'), tr);
      });
      tr.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          self._abrirExpediente(tr.getAttribute('data-id'), tr);
        }
      });
    });

    tbody.querySelectorAll('[data-selg-accion]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        // 📦1153 · El id del Aspirante es data-id. Con data-selg-accion el menú
        // recibía la cadena "menu", no hallaba al Aspirante y no abría nunca.
        self._menuFila(btn, btn.getAttribute('data-id'));
      });
    });

    this._renderPaginacion(total, paginas);
    this._marcarOrden();
  }

  _fila(a) {
    var self = this;
    var obs = a.observacion || (a.etiquetas && a.etiquetas.length ? a.etiquetas[0] : '');
    // 📦1153 · La fila de un dado de baja lo dice y muestra el motivo, la fecha y
    // el autor en la columna de observación.
    var esBaja = !!a.baja;
    return '<tr tabindex="0" data-id="' + this._escHtml(a.id) + '"' +
      (esBaja ? ' class="is-baja"' : '') + '>' +
      '<td><span class="selg-asp">' +
        '<span class="selg-av">' + this._escHtml(this._iniciales(a.nombre)) + '</span>' +
        '<span><span class="selg-asp__n">' + this._escHtml(a.nombre || '') + '</span>' +
        (esBaja ? '<span class="selg-badge selg-badge--amber">DADO DE BAJA</span>' : '') +
        (a.noContinua ? '<span class="selg-badge selg-badge--red">NO CONTINÚA</span>' : '') +
        '<span class="selg-asp__m">' + this._escHtml(a.correo || '') + '</span></span>' +
      '</span></td>' +
      '<td class="selg-num">' + this._escHtml(a.cedula || '') + '</td>' +
      '<td><span class="selg-contact">' +
        '<a class="selg-contact__tel" href="tel:' + this._escHtml(a.celular || '') + '" title="Llamar">' +
          this._iconoTelefono() + '</a>' +
        this._escHtml(a.celular || '') +
        '<a class="selg-contact__wa" href="' + this._escHtml(this._urlWhatsapp(a.celular)) + '" target="_blank" rel="noopener" title="WhatsApp">' +
          this._iconoWhatsapp() + '</a>' +
      '</span></td>' +
      '<td><span class="selg-chip selg-chip--cargo">' + this._escHtml(a.cargo || '—') + '</span></td>' +
      '<td class="selg-num">' + this._escHtml(this._fechaUI(a.fechaInicio)) + '</td>' +
      '<td>' + this._puntosAvance(a) + '</td>' +
      '<td>' + this._badgeApto(a) + '</td>' +
      '<td>' + this._chipEstado(a) + '</td>' +
      '<td>' + (esBaja
        ? '<span class="selg-chip selg-chip--slate">' + this._escHtml(a.motivoBaja || '—') + '</span>' +
          '<span class="selg-baja__meta">' + this._escHtml(this._textoBaja(a)) + '</span>'
        : (obs
          ? '<span class="selg-chip selg-chip--slate">' + this._escHtml(obs) + '</span>'
          : '<span class="selg-vacio">—</span>')) + '</td>' +
      '<td><button type="button" class="selg-rowmenu" data-selg-accion="menu" data-id="' + this._escHtml(a.id) + '" ' +
        'aria-label="Acciones de ' + this._escHtml(a.nombre || '') + '">' + this._iconoPuntos() + '</button></td>' +
    '</tr>';
    void self;
  }

  // 📦1153 · La línea de la baja: fecha + autor. Si la sesión no estaba activa el
  // main lo deja en null y acá se dice, en vez de mostrar un nombre inventado.
  _textoBaja(a) {
    var fecha = this._fechaUI(String(a.eliminadoEn || '').substring(0, 10));
    return 'Baja el ' + fecha +
      (a.eliminadoPor ? ' por ' + a.eliminadoPor : ' (sin autor registrado)');
  }

  // 📦1212 · "Resultado de pruebas" solo tiene sentido cuando el proceso
  // esta EN la etapa de pruebas. En las demas etapas el boton se oculta (el
  // registro se hace desde la tarjeta del expediente cuando ya existe).
  _puedeResultadoPruebas(a) {
    return !!a && !a.baja && !a.noContinua && a.procesoCerrado !== true &&
      a.etapaActual === 'pruebas';
  }

  // 📦1212 · Los puntos ya no llevan una inicial críptica ("M", "E"): cada
  // círculo muestra su NÚMERO de paso (1 a 6) o el check si ya quedó hecho.
  // Verde = hecho, azul = paso actual, azul claro = agendado y gris =
  // pendiente. Al lado se lee "Paso 2 de 6 · Entrevista".
  // 📦1225 · La clase extra (la del tablero) va en el MISMO elemento: antes
  // el tablero envolvia esto en otro <span class="selg-dots"> y los puntos
  // quedaban anidados dos veces.
  _puntosAvance(a, sinEtiqueta, claseExtra) {
    var etapas = a.etapas || {};
    var actual = a.etapaActual;
    var cerrado = a.procesoCerrado === true;
    var etiqueta = a.etiquetaActual || '';
    var self = this;
    var puntos = ETAPAS_FLUJO.map(function (k) {
      var et = etapas[k] || { estado: 'pendiente' };
      var paso = ETAPAS_FLUJO.indexOf(k) + 1;
      var clase, marca, estado;
      if (cerrado || et.estado === 'realizado') {
        clase = 'done'; marca = self._iconoCheck(); estado = 'hecho';
      } else if (k === actual) {
        clase = 'cur'; marca = String(paso); estado = 'paso actual';
      } else if (et.estado === 'en_curso' || et.estado === 'programado') {
        clase = 'prog'; marca = String(paso); estado = 'agendado';
      } else {
        clase = 'todo'; marca = String(paso); estado = 'pendiente';
      }
      return '<span class="selg-dot selg-dot--' + clase + '" title="Paso ' + paso + ' de ' +
        ETAPAS_FLUJO.length + ' · ' + self._escHtml(self._etiquetaEtapa(k)) + ' · ' + estado +
        '" aria-hidden="true">' + marca + '</span>';
    });
    void self;
    var pasoActual = ETAPAS_FLUJO.indexOf(actual) + 1;
    var textoPaso = cerrado
      ? 'Proceso completo · ' + etiqueta
      : (pasoActual > 0
        ? 'Paso ' + pasoActual + ' de ' + ETAPAS_FLUJO.length + ' · ' + etiqueta
        : etiqueta);
    return '<span class="selg-dots' + (claseExtra ? ' ' + claseExtra : '') + '">' + puntos.join('') +
      (sinEtiqueta ? '' : '<span class="selg-dots__l">' + this._escHtml(textoPaso) + '</span>') +
      '</span>';
  }

  // 📦1177 · La columna APTO lleva la DECISION de la etapa apto, no un guion:
  //   contratado · puntaje · el resultado que quedo en la etapa · el veredicto
  //   de la prueba psicotecnica (mientras la decision no se ha tomado).
  // El veredicto va aqui y no bajo el nombre: la misma informacion, en la
  // columna que le corresponde.
  _badgeApto(a) {
    if (a.aptoEstado === 'contratado') {
      return '<span class="selg-badge selg-badge--green">CONTRATADO</span>';
    }
    // 📦1219 · El apto DEFINIDO por las pruebas: verde, con el resultado que
    // se escribio (PASA, APTO o el puntaje).
    if (a.aptoEstado === 'apto') {
      var etApto = a.etapas && a.etapas.apto;
      var resApto = (etApto && etApto.resultado) ? String(etApto.resultado) : 'APTO';
      return '<span class="selg-badge selg-badge--green">' + this._escHtml(resApto) + '</span>';
    }
    // 📦1219 · El NO APTO: el proceso termina en el paso 4 (Apto por definir).
    if (a.aptoEstado === 'no_apto') {
      return '<span class="selg-badge selg-badge--red">NO APTO</span>';
    }
    if (a.aptoEstado === 'puntaje' && a.aptoPuntaje != null) {
      return '<span class="selg-badge selg-badge--slate">' + this._escHtml(String(a.aptoPuntaje)) + '</span>';
    }
    var et = a.etapas && a.etapas.apto;
    if (et && et.estado === 'realizado' && et.resultado) {
      return '<span class="selg-badge selg-badge--slate">' + this._escHtml(String(et.resultado)) + '</span>';
    }
    var p = a.pruebaPsico;
    if (p && p.veredicto) {
      var v = p.veredicto === 'pasa' ? 'PASA' : 'NO PASA';
      return this._badgePrueba(a, 'Prueba psicotécnica: ' + v + '. El APTO todavía no se define.');
    }
    return '<span class="selg-vacio">—</span>';
  }

  // El chip de próximo contacto: azul mientras sea hoy o futuro, ámbar si
  // venció y la contratación no está realizada (cap. 7.4).
  _chipEstado(a) {
    // 📦1177 · Cuando NO hay fecha, lo dice claro y deja programarla desde la
    // misma tabla: un guion no dice que falta.
    if (!a.proximoContacto) {
      return '<span class="selg-sincontacto" data-selg-estado="' + this._escHtml(a.id) + '" ' +
        'role="button" tabindex="0" title="Sin próximo contacto · clic para programarlo">Sin próximo contacto</span>';
    }
    var partes = a.proximoContacto.split('-');
    var corto = partes[2] + '-' + partes[1];
    var ct = a.etapas && a.etapas.contratacion;
    var cerrado = ct && ct.estado === 'realizado';
    var vencido = !cerrado && a.proximoContacto < this._hoyIso();
    return '<span class="selg-badge selg-badge--' + (vencido ? 'amber' : 'blue') + '" ' +
      'data-selg-estado="' + this._escHtml(a.id) + '" role="button" tabindex="0" ' +
      'title="Próximo contacto · clic para cambiar la fecha">' + this._escHtml(corto) + '</span>';
  }

  _urlWhatsapp(celular) {
    var num = String(celular || '').replace(/\D/g, '');
    if (!num) return '#';
    return 'https://wa.me/57' + num;
  }

  _renderPaginacion(total, paginas) {
    var self = this;
    var cont = this.container.querySelector('#selg-paginacion');
    var conteo = this.container.querySelector('#selg-conteo');
    if (conteo) {
      var desde = total === 0 ? 0 : ((this.pagina - 1) * this.paginacion) + 1;
      var hasta = Math.min(total, this.pagina * this.paginacion);
      conteo.textContent = this.verBajas
        ? total + (total === 1 ? ' dado de baja' : ' dados de baja') +
          (total ? ' · mostrando ' + desde + '-' + hasta : '') + ' · toda la empresa'
        : total + (total === 1 ? ' aspirante' : ' aspirantes') +
          (total ? ' · mostrando ' + desde + '-' + hasta : '') +
          ' · ' + this._mesEnPalabras(this.periodo || 'todos');
    }
    if (!cont) return;
    if (paginas <= 1) { cont.innerHTML = ''; return; }
    var html = '<button type="button" class="selg-page" data-selg-pag="' + (this.pagina - 1) + '"' +
      (this.pagina === 1 ? ' disabled' : '') + ' aria-label="Página anterior">‹</button>';
    for (var i = 1; i <= paginas; i++) {
      html += '<button type="button" class="selg-page' + (i === this.pagina ? ' is-on' : '') +
        '" data-selg-pag="' + i + '">' + i + '</button>';
    }
    html += '<button type="button" class="selg-page" data-selg-pag="' + (this.pagina + 1) + '"' +
      (this.pagina === paginas ? ' disabled' : '') + ' aria-label="Página siguiente">›</button>';
    cont.innerHTML = html;
    cont.querySelectorAll('[data-selg-pag]').forEach(function (b) {
      b.onclick = function () {
        var p = parseInt(b.getAttribute('data-selg-pag'), 10);
        if (p >= 1 && p <= paginas) { self.pagina = p; self._renderTabla(); }
      };
    });
  }

  _marcarOrden() {
    var self = this;
    this.container.querySelectorAll('[data-selg-sort]').forEach(function (th) {
      var col = th.getAttribute('data-selg-sort');
      var activa = col === self.filtros.columna;
      th.setAttribute('aria-sort', activa ? (self.filtros.direccion === 'asc' ? 'ascending' : 'descending') : 'none');
      var marca = th.querySelector('.selg-sort');
      if (!marca) {
        marca = document.createElement('span');
        marca.className = 'selg-sort';
        th.appendChild(marca);
      }
      marca.textContent = activa ? (self.filtros.direccion === 'asc' ? '▲' : '▼') : '';
    });
  }

  // ═══════════════════════════════════════════════════════════════════
  // VISTA TABLERO (cap. 6.5 · Fase 3)
  // ═══════════════════════════════════════════════════════════════════

  _columnasTablero() {
    return [
      { num: 1, etapa: 'memo', titulo: '1 · Memo por recibir', icono: this._iconoSobre() },
      { num: 2, etapa: 'entrevista', titulo: '2 · Entrevista', icono: this._iconoCalendario() },
      { num: 3, etapa: 'pruebas', titulo: '3 · Pruebas', icono: this._iconoCheckGrande() },
      { num: 4, etapa: 'apto', titulo: '4 · Apto por definir', icono: this._iconoInfo() },
      { num: 5, etapa: 'examenes', titulo: '5 · Exámenes médicos', icono: this._iconoExamen() },
      { num: 6, etapa: 'contratacion', titulo: '6 · Contratado', icono: this._iconoCheckGrande() }
    ];
  }

  // La columna de un aspirante = su etapa actual (cap. 4.6 y 8.5).
  _columnaDe(a) {
    switch (a.etapaActual) {
      // 📦1210 · Una columna por etapa del flujo: ya no hay dos etapas
      // que compartan la misma columna.
      case 'memo': return 1;
      case 'entrevista': return 2;
      case 'pruebas': return 3;
      case 'apto': return 4;
      case 'examenes': return 5;
      default: return 6;
    }
  }

  _renderTablero() {
    var self = this;
    var board = this.container.querySelector('#selg-board');
    if (!board) return;
    // 📦1153 · El tablero es de los activos: en "Dados de baja" no se pinta.
    if (this.verBajas) { board.innerHTML = ''; return; }
    // 📦1174 · Un proceso cerrado no se arrastra: sale del tablero.
    var lista = this._visibles().filter(function (a) { return !a.noContinua; });
    var cols = this._columnasTablero();
    var porColumna = {};
    cols.forEach(function (c) { porColumna[c.num] = []; });
    lista.forEach(function (a) { porColumna[self._columnaDe(a)].push(a); });

    board.innerHTML = cols.map(function (c) {
      var items = porColumna[c.num] || [];
      return '<div class="selg-col" data-selg-col="' + c.num + '" data-selg-etapa="' + c.etapa + '" ' +
        'aria-label="' + self._escHtml(c.titulo) + '">' +
        '<div class="selg-col__head">' + c.icono +
          '<span class="selg-col__t">' + self._escHtml(c.titulo) + '</span>' +
          '<span class="selg-col__n">' + items.length + '</span>' +
        '</div>' +
        '<div class="selg-col__body" data-selg-colbody="' + c.num + '">' +
          (items.length
            ? items.map(function (a) { return self._tarjeta(a); }).join('')
            : '<div class="selg-col__empty">Sin candidatos en esta etapa</div>') +
        '</div>' +
      '</div>';
    }).join('');

    board.querySelectorAll('.selg-tarjeta').forEach(function (card) {
      card.addEventListener('click', function () {
        self._abrirExpediente(card.getAttribute('data-id'), card);
      });
      card.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          self._abrirExpediente(card.getAttribute('data-id'), card);
        }
      });
      card.setAttribute('draggable', 'true');
      card.addEventListener('dragstart', function (e) {
        self._arrastrando = card.getAttribute('data-id');
        card.classList.add('is-dragging');
        if (e.dataTransfer) {
          try { e.dataTransfer.setData('text/plain', self._arrastrando); } catch (err) { /* noop */ }
        }
      });
      card.addEventListener('dragend', function () {
        card.classList.remove('is-dragging');
        self._arrastrando = null;
        board.querySelectorAll('.selg-col').forEach(function (c) { c.classList.remove('is-over'); });
      });
    });

    board.querySelectorAll('.selg-col').forEach(function (col) {
      col.addEventListener('dragover', function (e) {
        e.preventDefault();
        col.classList.add('is-over');
      });
      col.addEventListener('dragleave', function () { col.classList.remove('is-over'); });
      col.addEventListener('drop', function (e) {
        e.preventDefault();
        col.classList.remove('is-over');
        var id = self._arrastrando;
        self._arrastrando = null;
        if (!id) return;
        var etapa = col.getAttribute('data-selg-etapa');
        self._arrastrarAvance(id, etapa);
      });
    });
  }

  _tarjeta(a) {
    var obs = a.observacion || (a.etiquetas && a.etiquetas.length ? a.etiquetas[0] : '');
    return '<button type="button" class="selg-tarjeta" data-id="' + this._escHtml(a.id) + '">' +
      '<span class="selg-tarjeta__top">' +
        '<span class="selg-av selg-av--sm">' + this._escHtml(this._iniciales(a.nombre)) + '</span>' +
        '<span><span class="selg-tarjeta__n">' + this._escHtml(a.nombre || '') + '</span>' +
        '<span class="selg-tarjeta__c">' + this._escHtml(a.cargo || '') + '</span></span>' +
      '</span>' +
      // 📦1225 · El tablero muestra el MISMO avance que la tabla: los puntos
      // y el texto del paso ("Paso 6 de 6 · Contratado").
      this._puntosAvance(a, false, 'selg-dots--kb') +
      '<span class="selg-tarjeta__meta">' +
        '<span class="selg-meta"><span class="selg-meta__i">' + this._iconoCalendario() + '</span>Inicio ' +
          this._escHtml(this._fechaCorta(a.fechaInicio)) + '</span>' +
        '<span class="selg-meta"><span class="selg-meta__i">' + this._iconoTelefono() + '</span>' +
          this._escHtml(a.celular || '') + '</span>' +
        this._badgeApto(a) +
        (obs ? '<span class="selg-badge selg-badge--slate">' + this._escHtml(obs) + '</span>' : '') +
      '</span>' +
    '</button>';
  }

  // Arrastrar a la columna siguiente = registrarAvance (cap. 6.5).
  // La etapa que se registra es la que la tarjeta DEJA (la de su columna):
  // la etapa actual es la PRIMERA no realizada (cap. 4.6), asi que marcar la
  // etapa destino dejaria la tarjeta en la misma columna y daria por hecha
  // una etapa que el usuario no termino. Las advertencias del cap. 7.2
  // salen como confirmacion previa.
  _arrastrarAvance(id, etapaDestino) {
    var a = this.aspirantes.filter(function (x) { return x.id === id; })[0];
    if (!a) return;
    var self = this;
    var origen = a.etapaActual || 'memo';
    // 📦1217 · Arrastrar desde Pruebas NO avanza a ciegas: abre el modal
    // para registrar el resultado de la prueba, que es lo que permite
    // cerrar la etapa. Es la misma regla del modal, por el otro camino.
    if (origen === 'pruebas') {
      this._error('Para avanzar de Pruebas, registra el resultado de la prueba.');
      this._modalAvance(id);
      return;
    }
    var mensaje = 'Soltar en ' + this._etiquetaEtapa(etapaDestino) +
      ' marca como hecho el paso actual (' + this._etiquetaEtapa(origen) +
      ') con la fecha de hoy y avanza el proceso.';
    var avisos = this._advertenciasTransicion(a, origen, 'realizado');
    if (avisos.length) mensaje = avisos.join(' ') + ' ' + mensaje;
    this._confirmar(
      mensaje,
      function () {
        self._avanzar(id, origen, 'realizado', self._hoyIso(), null, null);
      }
    );
  }

  // ═══════════════════════════════════════════════════════════════════
  // EXPEDIENTE (cap. 6.4)
  // ═══════════════════════════════════════════════════════════════════

  // 📦1155 · El expediente vive en document.body. Dentro del contenedor de la
  // vista quedaba bajo el header de la app (z-index 200002), que le tapaba el
  // borde superior. Se crea una sola vez y se reutiliza.
  _panelExpediente() {
    var panel = document.getElementById('selg-exp');
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'selg-exp';
      panel.className = 'selg-exp';
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-modal', 'true');
      panel.setAttribute('aria-label', 'Expediente del aspirante');
      panel.hidden = true;
    }
    if (panel.parentNode !== document.body) document.body.appendChild(panel);
    return panel;
  }

  async _abrirExpediente(id, origen) {
    var self = this;
    this.seleccionado = id;
    this._filaOrigen = origen || null;
    var panel = this._panelExpediente();
    panel.hidden = false;
    panel.classList.add('is-open');

    var lista = this._visibles();
    var a = lista.filter(function (x) { return x.id === id; })[0] ||
      this._buscarEnVista(id);
    if (!a) return;

    this._renderExpediente(a, []);
    // Los eventos se piden SOLO de este aspirante (cap. 4.5).
    var d = await this._cargar({ eventosDe: id });
    if (d && d.eventos) this._renderExpediente(a, d.eventos);
    void self;
  }

  _cerrarExpediente() {
    var panel = document.getElementById('selg-exp');
    if (panel) { panel.hidden = true; panel.classList.remove('is-open'); }
    this.seleccionado = null;
    this._eventos = [];
    // El foco vuelve a la fila de origen (cap. 6.4 y QA-14).
    if (this._filaOrigen && typeof this._filaOrigen.focus === 'function') {
      try { this._filaOrigen.focus(); } catch (e) { /* noop */ }
    }
    this._filaOrigen = null;
  }

  _renderExpediente(a, eventos) {
    var panel = this._panelExpediente();
    var self = this;
    var obs = a.observacion || '';

    // 📦1177 · El expediente es de UNA persona: la lista de los demas
    // aspirantes no va aqui. Al abrir un aspirante, el panel de al lado
    // mostraba los otros y eso no era coherente con lo que se pidio.

    var chips = '<span class="selg-chip selg-chip--cargo">' + this._escHtml(a.cargo || '—') + '</span>' +
      this._badgeApto(a) +
      (obs ? '<span class="selg-badge selg-badge--slate">' + this._escHtml(obs) + '</span>' : '');

    var contacto = '<span class="selg-mchip">' + this._iconoTelefono() +
        '<a href="tel:' + this._escHtml(a.celular || '') + '">' + this._escHtml(this._celularBonito(a.celular)) + '</a></span>' +
      '<span class="selg-mchip">' + this._iconoSobre() +
        '<a href="mailto:' + this._escHtml(a.correo || '') + '">' + this._escHtml(a.correo || '—') + '</a></span>' +
      '<span class="selg-mchip">' + this._iconoId() + 'C.C. ' + this._escHtml(a.cedula || '—') + '</span>' +
      '<span class="selg-mchip">' + this._iconoCalendario() + 'Ingreso ' + this._escHtml(this._fechaUI(a.fechaInicio)) + '</span>';

    // 📦1153 · El expediente de un dado de baja lo dice arriba y cambia las
    // acciones: no se registra avance ni observación, se restaura.
    var avisoBaja = a.baja
      ? '<p class="selg-aviso selg-aviso--baja"><b>Dado de baja</b> · ' +
        this._escHtml(this._textoBaja(a) + ' · Motivo: ' + (a.motivoBaja || '—')) + '</p>'
      : '';

    panel.innerHTML =
      '<div class="selg-exp__inner">' +
        '<div class="selg-det">' +
          '<div class="selg-det__head">' +
            '<span class="selg-av selg-av--lg">' + this._escHtml(this._iniciales(a.nombre)) + '</span>' +
            '<span><span class="selg-det__n">' + this._escHtml(a.nombre || '') + '</span>' +
            '<span class="selg-det__chips">' + chips + '</span></span>' +
            '<button type="button" class="selg-det__volver" id="selg-volver" aria-label="Cerrar el expediente">Volver</button>' +
          '</div>' +
          '<div class="selg-det__avance">' + this._puntosAvance(a) + '</div>' +
          '<div class="selg-contact">' + contacto + '</div>' +
          avisoBaja +
          (a.noContinua
            ? '<p class="selg-aviso selg-aviso--nocontinua"><b>No continúa</b> · ' +
              this._escHtml(this._textoNoContinua(a) + ' · Motivo: ' + (a.noContinuaMotivo || '—')) + '</p>'
            : '') +
          // 📦1223 · Los botones van DENTRO de la linea de tiempo: no hay
          // tarjetas arriba, el boton esta en la linea que le toca.
          '<div class="selg-tl">' + this._timeline(a, eventos) + '</div>' +
          (a.baja
            ? '<div class="selg-actions">' +
                '<button type="button" class="selg-btn selg-btn--primary" data-selg-accion="restaurar" data-id="' + this._escHtml(a.id) + '">' +
                  this._iconoMas() + 'Restaurar</button>' +
              '</div>'
            : '<div class="selg-actions">' +
                (a.noContinua
                  ? '<button type="button" class="selg-btn selg-btn--primary" data-selg-accion="reabrir" data-id="' + this._escHtml(a.id) + '">' +
                    this._iconoMas() + 'Reabrir proceso</button>'
                  : '<button type="button" class="selg-btn selg-btn--primary" data-selg-accion="avance" data-id="' + this._escHtml(a.id) + '" title="Registrar el avance de la etapa actual">' +
                    this._iconoMas() + 'Registrar avance</button>' +
                    (this._puedeResultadoPruebas(a)
                      ? '<button type="button" class="selg-btn selg-btn--ghost" data-selg-accion="prueba" data-id="' + this._escHtml(a.id) + '">' +
                        this._iconoMas() + 'Resultado de pruebas</button>'
                      : '') +
                    '<button type="button" class="selg-btn selg-btn--ghost" data-selg-accion="nocontinua" data-id="' + this._escHtml(a.id) + '">' +
                    this._iconoMas() + 'No continúa</button>') +
                '<a class="selg-btn selg-btn--ghost" href="tel:' + this._escHtml(a.celular || '') + '">' +
                  this._iconoTelefono() + 'Llamar</a>' +
                '<a class="selg-btn selg-btn--ghost" href="mailto:' + this._escHtml(a.correo || '') + '">' +
                  this._iconoSobre() + 'Correo</a>' +
                '<a class="selg-btn selg-btn--ghost selg-btn--wa" href="' + this._escHtml(this._urlWhatsapp(a.celular)) + '" target="_blank" rel="noopener">' +
                  this._iconoWhatsapp() + 'WhatsApp</a>' +
              '</div>') +
          '<div class="selg-obs">' +
            '<span class="selg-obs__tag">OBSERVACION</span>' +
            '<p class="selg-obs__p">' + (obs ? this._escHtml(obs) : '<span class="selg-vacio">Sin observaciones</span>') + '</p>' +
            (a.etiquetas && a.etiquetas.length
              ? '<span class="selg-obs__tags">' + a.etiquetas.map(function (t) {
                  return '<span class="selg-chip selg-chip--slate">' + self._escHtml(t) + '</span>';
                }).join('') + '</span>'
              : '') +
            (a.baja ? '' :
              '<button type="button" class="selg-btn selg-btn--ghost selg-btn--sm" data-selg-accion="observacion" data-id="' + this._escHtml(a.id) + '">' +
                this._iconoMas() + 'Agregar observacion</button>') +
          '</div>' +
        '</div>' +
      '</div>';


    var volver = panel.querySelector('#selg-volver');
    if (volver) volver.onclick = function () { self._cerrarExpediente(); };
    panel.querySelectorAll('[data-selg-accion]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        var acc = btn.getAttribute('data-selg-accion');
        var id = btn.getAttribute('data-id');
        if (acc === 'avance') self._modalAvance(id);
        else if (acc === 'observacion') self._modalObservacion(id);
        else if (acc === 'prueba') self._modalPruebaPsico(id);
        else if (acc === 'resultados-prueba') self._modalResultadosPrueba(id);
        else if (acc === 'examen-medico') self._modalExamenMedico(id);
        else if (acc === 'ver-contratacion') self._irAContratacion(id);
        else if (acc === 'nocontinua') self._modalNoContinua(id);
        else if (acc === 'reabrir') self._reabrir(id);
        else if (acc === 'restaurar') {
          var obj = self._buscarEnVista(id);
          if (obj) self._restaurar(obj);
        }
      });
    });
  }


  // La línea de tiempo: los eventos (descendente) + el ítem fijo de
  // contratación (cap. 6.4).
  // ═══════════════════════════════════════════════════════════════════
  // 📦1216 · LA HORA OPCIONAL EN LA LINEA DE TIEMPO
  // La hora viaja con el evento (p. ej. la de la entrevista): si esta, se
  // muestra al lado de la fecha y en el tooltip del punto.
  // ═══════════════════════════════════════════════════════════════════

  // 📦1218 · El ORDEN de la linea de tiempo: por ETAPA (la secuencia del
  // proceso) y, DENTRO de la etapa, lo HECHO va arriba de lo AGENDADO.
  //
  // El orden por fecha sola metia un "programado" del 19-12 encima de un
  // resultado del 18-12: el plan de arriba tapaba el hecho de abajo, y el
  // proceso se leia al reves. La clave de cada grupo es su evento MAS
  // RECIENTE (asi el grupo queda donde estaba) y dentro del grupo manda el
  // estado: realizado, en curso, programado, pendiente.
  //
  // La etapa del evento es la MISMA que se ve en la linea: "contacto" era el
  // nombre viejo de la entrevista (📦1210) y sus eventos cuentan en el mismo
  // grupo. Los eventos SIN etapa (alta, baja, observacion) van cada uno por
  // su lado, en su fecha.
  _ordenarEventosSelg(eventos) {
    var self = this;
    var RANK = { realizado: 0, en_curso: 1, programado: 2, pendiente: 3 };
    var claveDe = function (ev, i) {
      if (ev.etapa === 'contacto') return 'etapa:entrevista';
      if (ev.etapa) return 'etapa:' + ev.etapa;
      return 'evento:' + i;
    };
    var rankDe = function (ev) {
      var e = self._estadoDe(ev);
      return (e && RANK[e] !== undefined) ? RANK[e] : 0;
    };
    var porFecha = function (x, y) {
      if (x.fecha === y.fecha) return String(y.createdAt).localeCompare(String(x.createdAt));
      return String(y.fecha).localeCompare(String(x.fecha));
    };
    var grupos = {};
    var claves = [];
    (eventos || []).forEach(function (ev, i) {
      var k = claveDe(ev, i);
      if (!grupos[k]) { grupos[k] = []; claves.push(k); }
      grupos[k].push(ev);
    });
    var info = claves.map(function (k) {
      var porFecha_ = grupos[k].slice().sort(porFecha);
      return {
        eventos: porFecha_.slice().sort(function (x, y) {
          var rx = rankDe(x);
          var ry = rankDe(y);
          if (rx !== ry) return rx - ry;
          return porFecha(x, y);
        }),
        // El ancla es el evento MAS RECIENTE del grupo: el grupo se queda
        // donde estaba (no se mueve por un agendado futuro).
        ancla: porFecha_[0]
      };
    });
    info.sort(function (g1, g2) { return porFecha(g1.ancla, g2.ancla); });
    var salida = [];
    info.forEach(function (g) { salida = salida.concat(g.eventos); });
    return salida;
  }

  _timeline(a, eventos) {
    var self = this;
    // 📦1218 · El orden lo pone _ordenarEventosSelg (por etapa y, dentro de
    // la etapa, lo hecho arriba de lo agendado).
    var items = this._ordenarEventosSelg(eventos || []);

    // 📦1223 · El boton del examen va en UNA sola linea (la del examen que
    // se leyo): el mismo dato en dos lineas seria ruido.
    var botonExamenPuesto = false;
    // 📦1226 · El boton "Ver en Contratacion" va en UNA sola linea (la de
    // la etapa "Contratado"): el mismo dato en dos lineas seria ruido.
    var botonContratacionPuesto = false;
    var html = items.map(function (ev) {
      // 📦1213 · El punto sigue al estado que marco la persona: calendario =
      // agendado, reloj = en curso, check = hecho. Antes el estado nunca
      // llegaba (el campo etapas_estado no existia) y todo salia con el check
      // verde: una entrevista "programada" se veia como realizada.
      var est = 'done';
      var estadoEvento = self._estadoDe(ev);
      if (ev.tipo !== 'alta' && ev.etapa && estadoEvento) {
        if (estadoEvento === 'programado') est = 'sched';
        else if (estadoEvento === 'en_curso') est = 'cur';
        else if (estadoEvento === 'pendiente') est = 'todo';
      }
      var punto = est === 'sched' ? self._iconoCalendario()
        : (est === 'cur' ? self._iconoReloj() : (est === 'todo' ? '' : self._iconoCheck()));
      // 📦1214 · El punto dice que significa: calendario = agendado, reloj =
      // en curso, check = hecho, gris = pendiente. El owner pregunto que
      // significaban los iconos (2026-12-17): el tooltip lo responde sin
      // que haya que adivinar.
      var sentido = est === 'sched' ? 'Programado (agendado, todavía no se realiza)'
        : (est === 'cur' ? 'En curso'
          : (est === 'todo' ? 'Pendiente' : 'Realizado'));
      var titulo = self._tituloEvento(ev);
      var badge = ev.tipo === 'alta' ? ''
        : (self._badgeEvento(ev) || '');
      // 📦1213 · El texto del evento es el resultado o, si no hay, el estado:
      // cuando es el estado, el badge ya lo dice y no se repite.
      var texto = ev.texto || '';
      if (texto && estadoEvento && texto.toUpperCase() === String(estadoEvento).toUpperCase()) {
        texto = '';
      }
      // 📦1219 · Si el texto es lo MISMO que el badge, no se repite.
      if (texto && badge && texto.toUpperCase() === String(badge.texto).toUpperCase()) {
        texto = '';
      }
      // 📦1223 · El boton va DENTRO de la linea que le toca: el de la
      // prueba psicotecnica en su linea y el del examen medico en la
      // linea del examen que se leyo (el REALIZADO).
      var acciones = '';
      if (ev.tipo === 'prueba_psico' && a.pruebaPsico) {
        acciones = '<span class="selg-tl__acciones">' +
          '<button type="button" class="selg-btn selg-btn--ghost selg-btn--sm" ' +
            'data-selg-accion="resultados-prueba" data-id="' + self._escHtml(a.id) + '">' +
            'Ver resultados</button>' +
        '</span>';
      } else if (ev.etapa === 'examenes' && !botonExamenPuesto && estadoEvento === 'realizado') {
        var et = a.etapas && a.etapas.examenes;
        if (et && et.examenMedico) {
          botonExamenPuesto = true;
          acciones = '<span class="selg-tl__acciones">' +
            '<button type="button" class="selg-btn selg-btn--ghost selg-btn--sm" ' +
              'data-selg-accion="examen-medico" data-id="' + self._escHtml(a.id) + '">' +
              'Ver información</button>' +
          '</span>';
        }
      } else if (ev.etapa === 'contratacion' && !botonContratacionPuesto && a.contratacionId) {
        // 📦1226 · La etapa "Contratado" CONECTA con el módulo de
        // Contratación: el proceso ya nacio (lo creo el puente) y desde
        // acá se abre la pestaña donde se sigue trabajando.
        botonContratacionPuesto = true;
        acciones = '<span class="selg-tl__acciones">' +
          '<button type="button" class="selg-btn selg-btn--ghost selg-btn--sm" ' +
            'data-selg-accion="ver-contratacion" data-id="' + self._escHtml(a.id) + '">' +
            'Ver en Contratación</button>' +
        '</span>';
        texto = (texto ? texto + ' · ' : '') +
          'Proceso de contratación creado · Paso ' + (a.contratacionPaso || 1) + '/6';
      }
      return '<div class="selg-tl__item">' +
        '<span class="selg-tl__dot selg-tl__dot--' + est + '" title="' +
          self._escHtml(sentido + ' · ' + self._fechaUI(ev.fecha) +
            (ev.hora ? ' ' + ev.hora : '')) + '">' + punto + '</span>' +
        '<span class="selg-tl__date">' +
          self._escHtml(self._fechaCorta(ev.fecha) + (ev.hora ? ' · ' + ev.hora : '')) +
        '</span>' +
        '<div class="selg-tl__body"><b>' + self._escHtml(titulo) +
          (badge ? ' <span class="selg-badge selg-badge--' + badge.tone + '">' + self._escHtml(badge.texto) + '</span>' : '') +
          '</b>' + acciones + (texto ? '<span>' + self._escHtml(texto) + '</span>' : '') + '</div>' +
      '</div>';
    }).join('');

    var ct = a.etapas && a.etapas.contratacion;
    // 📦1210 · Un proceso cerrado ya no ofrece la contratacion pendiente:
    // no queda nada que firmar.
    if (!a.procesoCerrado && (!ct || ct.estado !== 'realizado')) {
      html += '<div class="selg-tl__item">' +
        '<span class="selg-tl__dot selg-tl__dot--todo" title="' +
          this._escHtml('Pendiente · aún no llega') + '">' + this._iconoDocumento() + '</span>' +
        '<span class="selg-tl__date">&nbsp;</span>' +
        '<div class="selg-tl__body"><b>Contratación y firma electrónica</b>' +
        '<span>Se habilita al aprobar exámenes · continúa en la pestaña Contratación</span></div>' +
      '</div>';
    }
    return html;
  }

  // 📦1226 · La conexión con el módulo de Contratación: desde la línea de
  // tiempo del expediente se abre la pestaña "Contratación" del módulo
  // "Selección y Contratación". Si la navegación no está disponible, se
  // avisa (el proceso de contratación existe igual).
  _irAContratacion() {
    var mainCanvas = document.querySelector('.main-canvas');
    if (mainCanvas && typeof window.showSubmoduleContent === 'function') {
      if (typeof this.destroy === 'function') {
        try { this.destroy(); } catch (e) { /* el teardown no bloquea la navegacion */ }
      }
      window.showSubmoduleContent(mainCanvas, 'Selección y Contratación', 'Contratación');
      return;
    }
    this._ok('El proceso de contratación está en la pestaña Contratación.');
  }

  _tituloEvento(ev) {
    if (ev.tipo === 'alta') return 'Ingreso del aspirante';
    if (ev.tipo === 'baja') return 'Baja del aspirante';
    if (ev.tipo === 'restauracion') return 'Restauración';
    if (ev.tipo === 'proximo_contacto') return 'Próximo contacto';
    if (ev.tipo === 'observacion') return 'Observación';
    if (ev.tipo === 'prueba_psico') return 'Prueba psicotécnica';
    if (ev.tipo === 'no_continua') return 'No continúa';
    if (ev.tipo === 'reapertura') return 'Proceso reabierto';
    // 📦1210 · "contacto" ya no es una etapa: los eventos viejos de esa
    // etapa son la entrevista (el paso 2 del proceso).
    if (ev.etapa === 'contacto') return 'Entrevista';
    if (ev.etapa === 'pruebas') return 'Pruebas';
    if (ev.etapa === 'entrevista') return 'Entrevista';
    if (ev.etapa === 'apto') return 'Apto';
    if (ev.etapa === 'examenes') return 'Exámenes médicos ocupacionales';
    if (ev.etapa === 'memo') return 'Memo por recibir';
    if (ev.etapa === 'contratacion') return 'Contratación';
    return 'Avance';
  }

  // 📦1213 · El ESTADO del evento. El que guardo la persona va en su propia
  // columna (etapasEstado). Los eventos VIEJOS no lo guardaban, pero su
  // texto es el resultado o, cuando no hay resultado, el estado: si el
  // texto dice "programado", el evento es un "programado".
  _estadoDe(ev) {
    if (ev.etapasEstado) return ev.etapasEstado;
    // Solo los eventos de ETAPA deducen su estado del texto: el texto de un
    // evento de etapa es el resultado o, si no hay resultado, el estado. Una
    // observacion que diga "realizado" no es un avance.
    if (ev.tipo !== 'etapa') return null;
    var t = String(ev.texto || '').trim().toLowerCase();
    if (t === 'realizado' || t === 'programado' || t === 'en_curso' || t === 'pendiente') {
      return t;
    }
    return null;
  }

  // 📦1213 · La etiqueta del evento sale del ESTADO que marco la persona.
  _badgeEstado(estado) {
    var e = String(estado || '');
    if (e === 'realizado') return { tone: 'green', texto: 'REALIZADO' };
    if (e === 'programado') return { tone: 'blue', texto: 'PROGRAMADO' };
    if (e === 'en_curso') return { tone: 'amber', texto: 'EN CURSO' };
    if (e === 'pendiente') return { tone: 'slate', texto: 'PENDIENTE' };
    return null;
  }

  _badgeEvento(ev) {
    if (ev.tipo === 'baja') return { tone: 'amber', texto: 'DADO DE BAJA' };
    if (ev.tipo === 'restauracion') return { tone: 'green', texto: 'RESTAURADO' };
    if (ev.tipo === 'no_continua') return { tone: 'red', texto: 'NO CONTINÚA' };
    if (ev.tipo === 'reapertura') return { tone: 'blue', texto: 'REABIERTO' };
    if (ev.tipo === 'prueba_psico') {
      return String(ev.texto || '').indexOf('NO PASA') >= 0
        ? { tone: 'red', texto: 'NO PASA' }
        : { tone: 'green', texto: 'PASA' };
    }
    // 📦1213 · El apto es una DECISION: su etiqueta es el veredicto
    // (contratado o el puntaje), no el estado de la etapa.
    if (ev.etapa === 'apto') {
      if (String(ev.texto || '').toUpperCase() === 'CONTRATADO') {
        return { tone: 'green', texto: 'CONTRATADO' };
      }
      // 📦1219 · El evento del APTO automatico trae la DECISION y el porque
      // en el texto: el badge dice la decision (APTO / NO APTO), no el texto
      // entero (decir la frase dos veces es ruido).
      var txtApto = String(ev.texto || '').toUpperCase();
      if (txtApto.indexOf('NO APTO') === 0) return { tone: 'red', texto: 'NO APTO' };
      if (txtApto.indexOf('APTO') === 0) return { tone: 'green', texto: 'APTO' };
      var estadoApto = this._estadoDe(ev);
      if (estadoApto && estadoApto !== 'realizado') {
        var badgeApto = this._badgeEstado(estadoApto);
        if (badgeApto) return badgeApto;
      }
      return { tone: 'slate', texto: String(ev.texto || '') };
    }
    // 📦1213 · El estado que marco la persona manda: un "programado" se
    // etiqueta PROGRAMADO y no REALIZADO.
    var estado = this._estadoDe(ev);
    var badge = this._badgeEstado(estado);
    if (badge) {
      if (ev.etapa === 'contratacion' && estado === 'realizado') {
        return { tone: 'green', texto: 'CONTRATADO' };
      }
      return badge;
    }
    // Los eventos viejos (que no guardaban estado) siguen la regla de antes.
    if (ev.etapa === 'examenes') return { tone: 'blue', texto: 'PROGRAMADO' };
    if (ev.etapa === 'contratacion') return { tone: 'green', texto: 'CONTRATADO' };
    // 📦1210 · Los eventos viejos de la etapa "contacto" son la entrevista
    // (el paso 2 del proceso): llevan el mismo badge que los de entrevista.
    if (ev.etapa === 'pruebas' || ev.etapa === 'entrevista' || ev.etapa === 'contacto') {
      return { tone: 'green', texto: 'REALIZADO' };
    }
    return null;
  }

  // ═══════════════════════════════════════════════════════════════════
  // 📦1214 · LA FECHA PROGRAMADA DE UNA ETAPA
  // Un avance no puede ser anterior a la fecha en que la etapa se
  // programo (el owner lo pidio el 17-dic-2026: la entrevista estaba
  // agendada para el 18 y se pudo registrar el avance con fecha 17).
  // ═══════════════════════════════════════════════════════════════════

  // La fecha programada sale del ULTIMO evento "programado" de esa etapa:
  // la bitacora es append-only y guarda el estado que marco la persona
  // (📦1213), asi que la fecha sobrevive a que la etapa pase a "realizado".
  _fechaProgramadaDe(etapa, id) {
    var evs = this._eventos || [];
    var mejor = null;
    for (var i = 0; i < evs.length; i++) {
      var ev = evs[i];
      if (!ev || ev.tipo !== 'etapa' || ev.etapa !== etapa) continue;
      if (id && ev.aspiranteId && ev.aspiranteId !== id) continue;
      if (this._estadoDe(ev) !== 'programado' || !ev.fecha) continue;
      if (!mejor || String(ev.createdAt || '') > String(mejor.createdAt || '')) mejor = ev;
    }
    return mejor ? mejor.fecha : null;
  }

  // Si la etapa SIGUE en "programado", su propia fecha manda; si ya avanzo,
  // la fecha programada se busca en la bitacora.
  _fechaProgramada(etapa, a) {
    var et = a && a.etapas && a.etapas[etapa];
    if (et && et.estado === 'programado' && et.fecha) return et.fecha;
    return this._fechaProgramadaDe(etapa, a ? a.id : null);
  }

  // 📦1214 · El conflicto: el avance es anterior a la fecha programada.
  // Devuelve null si no hay conflicto. "programado" es la reprogramacion
  // (cambia la fecha) y "pendiente" no afirma ningun hecho: los dos pueden
  // llevar cualquier fecha.
  _conflictoFechaProgramada(a, etapa, estado, fecha) {
    if (estado !== 'realizado' && estado !== 'en_curso') return null;
    var prog = this._fechaProgramada(etapa, a);
    if (!prog || !fecha) return null;
    var f = String(fecha).substring(0, 10);
    var p = String(prog).substring(0, 10);
    if (f >= p) return null;
    return {
      etapa: etapa,
      fecha: f,
      fechaProgramada: p,
      mensaje: 'La etapa "' + this._etiquetaEtapaMensaje(etapa) +
        '" está programada para el ' + this._fechaUI(p) +
        ': no se puede registrar un avance con fecha ' + this._fechaUI(f) +
        ', que es anterior a la fecha programada. Si la etapa se adelantó, ' +
        'reprográmala antes con la nueva fecha.'
    };
  }

  // La etapa como se nombra dentro de un mensaje (la de la tabla dice
  // "Contratado", que dentro de una frase queda raro).
  _etiquetaEtapaMensaje(etapa) {
    return {
      memo: 'Memo por recibir', entrevista: 'Entrevista', pruebas: 'Pruebas',
      apto: 'Apto por definir', examenes: 'Exámenes médicos', contratacion: 'Contratación'
    }[etapa] || etapa;
  }

  // ═══════════════════════════════════════════════════════════════════
  // 📦1174 · PRUEBA PSICOTÉCNICA Y "NO CONTINÚA"
  // El informe del proveedor no trae veredicto: la decisión y su motivo los
  // pone el selector. La app guarda los datos, el veredicto y el por qué.
  // ═══════════════════════════════════════════════════════════════════

  // El chip del veredicto: se lee de un vistazo, sin abrir el expediente.
  // 📦1177 · Con titulo opcional: en la columna APTO dice que el veredicto es
  // de la prueba psicotecnica y que el APTO todavia no esta definido.
  _badgePrueba(a, titulo) {
    var p = a.pruebaPsico;
    if (!p || !p.veredicto) return '';
    var texto = p.veredicto === 'pasa' ? 'PASA' : 'NO PASA';
    return '<span class="selg-badge selg-badge--' + (p.veredicto === 'pasa' ? 'green' : 'red') + '"' +
      (titulo ? ' title="' + this._escHtml(titulo) + '"' : '') + '>' + texto + '</span>';
  }

  _textoNoContinua(a) {
    var fecha = this._fechaUI(String(a.noContinuaEn || '').substring(0, 10));
    return 'Cerrado el ' + fecha +
      (a.noContinuaPor ? ' por ' + a.noContinuaPor : ' (sin autor registrado)');
  }

  // 📦1221 · El DETALLE de la prueba psicotécnica: el que antes estaba
  // siempre a la vista en el expediente y ahora vive en el modal. La regla:
  // lo que casi nadie mira no se queda siempre a la vista.
  _detallePrueba(a) {
    var self = this;
    var p = a.pruebaPsico || {};
    var pasa = p.veredicto === 'pasa';
    var disc = p.disc || null;
    var barras = '';
    if (disc) {
      barras = '<div class="selg-psico__disc">' +
        ['d', 'i', 's', 'c'].map(function (k) {
          var v = Number(disc[k]);
          var ancho = Math.max(0, Math.min(100, isNaN(v) ? 0 : v));
          return '<span class="selg-psico__bar">' +
            '<b>' + k.toUpperCase() + '</b>' +
            '<span class="selg-psico__track"><span class="selg-psico__fill" style="width:' + ancho + '%"></span></span>' +
            '<em>' + self._escHtml(String(disc[k])) + '</em>' +
          '</span>';
        }).join('') +
      '</div>';
    }
    var anclas = (p.anclas || []).length
      ? '<div class="selg-psico__anclas">' + (p.anclas || []).map(function (an) {
          return '<span class="selg-chip selg-chip--slate">' + self._escHtml(an.nombre) +
            (an.puntaje != null ? ' · ' + self._escHtml(String(an.puntaje)) : '') +
            (an.nivel ? ' · ' + self._escHtml(an.nivel) : '') + '</span>';
        }).join('') + '</div>'
      : '';
    var datos = [];
    if (p.proveedor) datos.push('Prueba: ' + p.proveedor);
    if (p.fecha) datos.push('Informe del ' + this._fechaUI(p.fecha));
    if (p.perfil) datos.push('Perfil DISC: ' + p.perfil);
    if (p.dominantes) datos.push('Dominantes: ' + p.dominantes);
    if (p.patron) datos.push('Patrón: ' + p.patron);
    if (p.experiencia) datos.push('Experiencia: ' + p.experiencia);
    if (p.fase) datos.push('Fase: ' + p.fase);
    return '<div class="selg-psico selg-psico--detalle">' +
      '<div class="selg-psico__head">' +
        '<span class="selg-psico__t">Prueba psicotécnica</span>' +
        '<span class="selg-badge selg-badge--' + (pasa ? 'green' : 'red') + '">' +
          (pasa ? 'PASA' : 'NO PASA') + '</span>' +
      '</div>' +
      (datos.length ? '<p class="selg-psico__meta">' + this._escHtml(datos.join(' · ')) + '</p>' : '') +
      barras +
      anclas +
      ((p.anclasInforme || []).length > (p.anclas || []).length
        ? '<p class="selg-psico__meta">El informe trae ' + (p.anclasInforme || []).length +
          ' anclas; se registron las ' + (p.anclas || []).length + ' de mayor puntaje.</p>'
        : '') +
      (p.veredictoOrigen === 'perfil' && p.evaluacion
        ? '<p class="selg-psico__meta">Veredicto del perfil de aceptación (v' +
            (p.evaluacion.perfilVersion == null ? '?' : p.evaluacion.perfilVersion) + '): ' +
            (p.evaluacion.criterios || []).filter(function (c) { return c.ok === false; }).length +
            ' criterio(s) sin cumplir.</p>'
        : '<p class="selg-psico__meta">Decisión manual (sin perfil de aceptación).</p>') +
      '<p class="selg-psico__motivo"><b>Por qué:</b> ' + this._escHtml(p.motivo || '—') + '</p>' +
      '<p class="selg-psico__firma">' + this._escHtml(
        (p.decididoPor ? 'Decidido por ' + p.decididoPor : 'Sin autor registrado') +
        (p.decididoEn ? ' el ' + this._fechaUI(String(p.decididoEn).substring(0, 10)) : '')) + '</p>' +
    '</div>';
  }

  // 📦1221 · El modal del RESULTADO de la prueba psicotécnica: lo que abre
  // el boton "Ver resultados". Solo LEE: para cambiar el veredicto esta el
  // modal "Resultado de pruebas".
  _modalResultadosPrueba(id) {
    var self = this;
    var a = this._buscarEnVista(id);
    if (!a) return;
    var html = '<div class="selg-modal-backdrop" id="selg-backdrop">' +
      '<div class="ct-modal selg-modal selg-modal--psico" role="dialog" aria-modal="true" aria-labelledby="selg-rp-titulo">' +
        '<div class="ct-modal__head"><div>' +
          '<h2 class="ct-modal__title" id="selg-rp-titulo">Resultado de la prueba psicotécnica</h2>' +
          '<p class="ct-modal__sub">' + this._escHtml(a.nombre || '') + '</p>' +
        '</div><button class="ct-modal__close" type="button" aria-label="Cerrar">×</button></div>' +
        '<div class="ct-modal__body">' +
          this._detallePrueba(a) +
        '</div>' +
      '</div>' +
    '</div>';
    var wrap = document.createElement('div');
    wrap.innerHTML = html;
    var backdrop = wrap.firstChild;
    document.body.appendChild(backdrop);
    var cerrar = function () { if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop); };
    backdrop.querySelector('.ct-modal__close').onclick = cerrar;
    backdrop.onclick = function (e) { if (e.target === backdrop) cerrar(); };
  }


  // 📦1222 · El modal del EXAMEN MÉDICO: la información relevante del
  // documento (recomendaciones, restricciones, los exámenes que se
  // hicieron, la IPS, el concepto). Solo LEE: la evidencia ya está
  // guardada con la etapa.
  _modalExamenMedico(id) {
    var self = this;
    var a = this._buscarEnVista(id);
    if (!a) return;
    var et = a.etapas && a.etapas.examenes;
    var ev = et && et.examenMedico;
    if (!ev) return;
    var tipo = ev.tipo === 'certificado' ? 'Certificado de aptitud' : 'Remisión médica';
    var detalle = !!(ev.recomendaciones || ev.restricciones || ev.examenes || ev.ips ||
      ev.conceptoAltura || ev.espaciosConfinados || ev.manipulacionAlimento || ev.motivoRestriccion);
    var fila = function (k, v) {
      if (!v) return "";
      return '<div class="selg-exmed-fila"><span class="selg-exmed-fila__k">' + k + '</span>' +
        '<span class="selg-exmed-fila__v">' + self._escHtml(String(v)) + '</span></div>';
    };
    var bloque = function (titulo, cuerpo) {
      if (!cuerpo) return "";
      return '<div class="selg-exmed-bloque"><h3 class="selg-exmed-bloque__t">' + titulo +
        '</h3>' + cuerpo + '</div>';
    };
    var documento = fila('Documento', ev.archivo) +
      fila('Fecha del examen', ev.fecha ? self._fechaUI(ev.fecha) : '') +
      fila('Concepto', ev.concepto) +
      fila('Evaluación', ev.tipoEvaluacion) +
      fila('IPS', ev.ips) +
      fila('Evaluador', ev.empleador) +
      fila('Empresa usuaria', ev.empresaUsuaria);
    var recomendaciones = fila('Recomendaciones', ev.recomendaciones);
    var restricciones = fila('Restricciones', ev.restricciones) +
      fila('Motivo de la restricción', ev.motivoRestriccion);
    var examenes = fila('Exámenes realizados', ev.examenes);
    // 📦1222 · Un concepto que el documento dice "NINGUNO" no es un dato:
    // es la ausencia del dato. Se oculta (las RESTRICCIONES no: ahí
    // "NINGUNO" significa "sin restricciones", que sí es información).
    var vacio = function (x) { return !x || /^NINGUNO$|^NO DISPONIBLE$|^N\/A$/i.test(String(x).trim()); };
    var filaOp = function (k, x) { return vacio(x) ? '' : fila(k, x); };
    var conceptos = filaOp('Trabajo en altura', ev.conceptoAltura) +
      filaOp('Espacios confinados', ev.espaciosConfinados) +
      filaOp('Manipulación de alimentos', ev.manipulacionAlimento) +
      filaOp('Incluir SVE', ev.sve);
    var html = '<div class="selg-modal-backdrop" id="selg-backdrop">' +
      '<div class="ct-modal selg-modal selg-modal--psico" role="dialog" aria-modal="true" aria-labelledby="selg-em-titulo">' +
        '<div class="ct-modal__head"><div>' +
          '<h2 class="ct-modal__title" id="selg-em-titulo">Examen médico</h2>' +
          '<p class="ct-modal__sub">' + this._escHtml(a.nombre || '') + ' · ' + this._escHtml(tipo) + '</p>' +
        '</div><button class="ct-modal__close" type="button" aria-label="Cerrar">×</button></div>' +
        '<div class="ct-modal__body">' +
          (detalle ? "" :
            '<p class="selg-aviso selg-aviso--info">Este examen se registró antes de que la app guardara la información del documento. Abrí "Registrar avance" y tocá "Leer el examen" para volver a leerlo: ahí salen las recomendaciones, las restricciones y los exámenes que se hicieron.</p>') +
          bloque('El documento', documento) +
          bloque('Recomendaciones', recomendaciones) +
          bloque('Restricciones', restricciones) +
          bloque('Exámenes realizados', examenes) +
          bloque('Conceptos', conceptos) +
        '</div>' +
      '</div>' +
    '</div>';
    var wrap = document.createElement('div');
    wrap.innerHTML = html;
    var backdrop = wrap.firstChild;
    document.body.appendChild(backdrop);
    var cerrar = function () { if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop); };
    backdrop.querySelector('.ct-modal__close').onclick = cerrar;
    backdrop.onclick = function (e) { if (e.target === backdrop) cerrar(); };
  }

  _modalPruebaPsico(id) {
    var self = this;
    var a = this._buscarEnVista(id);
    if (!a) return;
    var p = a.pruebaPsico || {};
    var perfiles = (this.perfilesDisc && this.perfilesDisc.length)
      ? this.perfilesDisc : ['personal', 'laboral', 'combinado'];
    var niveles = (this.nivelesAncla && this.nivelesAncla.length)
      ? this.nivelesAncla : ['Muy alto', 'Alto', 'Moderado', 'Bajo'];
    var disc = p.disc || {};
    var anclas = p.anclas || [];

    var html = '<div class="selg-modal-backdrop" id="selg-backdrop">' +
      '<div class="ct-modal selg-modal selg-modal--psico" role="dialog" aria-modal="true" aria-labelledby="selg-ps-titulo">' +
        '<div class="ct-modal__head"><div>' +
          '<h2 class="ct-modal__title" id="selg-ps-titulo">Resultado de la prueba psicotécnica</h2>' +
          '<p class="ct-modal__sub">' + this._escHtml(a.nombre || '') + '</p>' +
        '</div><button class="ct-modal__close" type="button" aria-label="Cerrar">×</button></div>' +
        '<div class="ct-modal__body">' +
          '<p class="selg-aviso selg-aviso--info">El informe del proveedor no trae veredicto: la decisión y su motivo los ponés vos.</p>' +
          // 📦1174 · El dropzone lee el PDF y LLENA el formulario. No decide:
          // lo que se extrae es para que la persona lo revise y lo confirme.
          '<div class="selg-drop" id="selg-ps-drop" tabindex="0" role="button" ' +
            'aria-label="Soltar el informe de la prueba psicotécnica">' +
            '<input type="file" id="selg-ps-file" accept="application/pdf,.pdf" hidden />' +
            '<span class="selg-drop__t">Soltá el informe en PDF acá</span>' +
            '<span class="selg-drop__s">o hacé clic para buscarlo · los datos se llenan solos, vos los revisás</span>' +
          '</div>' +
          '<p class="selg-aviso" id="selg-ps-dropmsg" hidden></p>' +
          this._campoFecha('selg-ps-fecha', 'Fecha del informe', 'Seleccione...', p.fecha || this._hoyIso()) +
          '<label class="selg-field"><span>Prueba / proveedor</span>' +
            '<input type="text" id="selg-ps-proveedor" maxlength="80" placeholder="Ancla de Carrera + DISC" value="' + this._escHtml(p.proveedor || '') + '" /></label>' +
          this._campoLista('selg-ps-perfil', 'Perfil DISC', 'Perfil',
            '<select id="selg-ps-perfil" class="selg-dd__native">' +
              perfiles.map(function (x) {
                return '<option value="' + self._escHtml(x) + '"' +
                  (x === (p.perfil || 'laboral') ? ' selected' : '') + '>' + self._escHtml(x) + '</option>';
              }).join('') +
            '</select>') +
          '<div class="selg-psico__campos">' +
            ['d', 'i', 's', 'c'].map(function (k) {
              return '<label class="selg-field"><span>' + k.toUpperCase() + '</span>' +
                '<input type="number" min="0" max="99" id="selg-ps-' + k + '" value="' +
                self._escHtml(disc[k] == null ? '' : String(disc[k])) + '" /></label>';
            }).join('') +
          '</div>' +
          '<label class="selg-field"><span>Dimensiones dominantes</span>' +
            '<input type="text" id="selg-ps-dominantes" maxlength="60" placeholder="S, C" value="' + this._escHtml(p.dominantes || '') + '" /></label>' +
          '<label class="selg-field"><span>Patrón clásico</span>' +
            '<input type="text" id="selg-ps-patron" maxlength="60" placeholder="Perfeccionista" value="' + this._escHtml(p.patron || '') + '" /></label>' +
          '<div class="selg-psico__anclasform">' +
            '<span>Anclas principales (hasta 3)</span>' +
            [0, 1, 2].map(function (i) {
              var an = anclas[i] || {};
              return '<div class="selg-psico__ancla">' +
                '<input type="text" id="selg-ps-an-n' + i + '" maxlength="60" placeholder="Ancla" value="' + self._escHtml(an.nombre || '') + '" />' +
                '<input type="text" id="selg-ps-an-p' + i + '" placeholder="Puntaje" value="' + self._escHtml(an.puntaje == null ? '' : String(an.puntaje)) + '" />' +
                '<select id="selg-ps-an-v' + i + '">' +
                  '<option value="">Nivel</option>' +
                  niveles.map(function (n) {
                    return '<option value="' + self._escHtml(n) + '"' + (n === an.nivel ? ' selected' : '') + '>' + self._escHtml(n) + '</option>';
                  }).join('') +
                '</select>' +
              '</div>';
            }).join('') +
          '</div>' +
          this._campoLista('selg-ps-veredicto', 'Veredicto', 'Elegí una opción',
            '<select id="selg-ps-veredicto" class="selg-dd__native">' +
              '<option value="">Elegí una opción</option>' +
              '<option value="pasa"' + (p.veredicto === 'pasa' ? ' selected' : '') + '>Pasa</option>' +
              '<option value="no_pasa"' + (p.veredicto === 'no_pasa' ? ' selected' : '') + '>No pasa</option>' +
            '</select>') +
          '<label class="selg-field"><span>Motivo de la decisión (obligatorio)</span>' +
            '<textarea id="selg-ps-motivo" rows="3" maxlength="280" placeholder="Por qué califica para seguir, o por qué no.">' + this._escHtml(p.motivo || '') + '</textarea></label>' +
          // 📦1175 · Sin parámetros de aceptación NO hay veredicto que
          // proponer. El aviso va ACOMPAÑANDO al veredicto (que es donde
          // se decide) y trae el botón para escribirlos: un texto arriba
          // del formulario no se ve cuando el modal está scrolleado, y la
          // app parecía no proponer nada (así lo vio el owner).
          '<p class="selg-aviso selg-aviso--baja" id="selg-ps-sinperfil" hidden>' +
            '<span id="selg-ps-sinperfil-txt"></span>' +
            '<button type="button" class="selg-btn selg-btn--ghost" id="selg-ps-escribir">Escribir los parámetros</button>' +
          '</p>' +
          '<p class="selg-aviso" id="selg-ps-errores" hidden></p>' +
        '</div>' +
        '<div class="ct-modal__foot">' +
          '<button class="ct-btn ct-btn--ghost" type="button" data-action="close">Cancelar</button>' +
          '<button class="ct-btn ct-btn--primary" type="button" data-action="save">Guardar</button>' +
        '</div>' +
      '</div></div>';

    var wrap = document.createElement('div');
    wrap.innerHTML = html;
    var backdrop = wrap.firstChild;
    document.body.appendChild(backdrop);

    var cerrar = function () { if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop); };
    var pedirCierre = function () { self._cerrarConPregunta(backdrop, cerrar); };
    backdrop.querySelector('.ct-modal__close').onclick = pedirCierre;
    backdrop.querySelector('[data-action="close"]').onclick = pedirCierre;
    backdrop.onclick = function (e) { if (e.target === backdrop) pedirCierre(); };
    self._initSelgPickers(backdrop);

    var caja = backdrop.querySelector('#selg-ps-errores');
    // 📦1175 · El aviso de "no hay parámetros" y su botón. El estado
    // del perfil se pregunta una vez (al abrir el modal) y el aviso se
    // repinta cuando llega el informe.
    var avisoSinPerfil = backdrop.querySelector('#selg-ps-sinperfil');
    var txtSinPerfil = backdrop.querySelector('#selg-ps-sinperfil-txt');
    var btnEscribir = backdrop.querySelector('#selg-ps-escribir');
    var estadoPerfil = 'desconocido';   // 'sin' | 'con' | 'desconocido'
    var evaluacionVista = null;
    // El aviso solo se pinta cuando YA se leyó el informe: antes de
    // eso no se sabe si el perfil lo va a evaluar, y el texto mentiría.
    var informeLeido = false;
    // 📦1175h · El mensaje del informe NO puede mentir. Antes, cuando
    // la app no encontraba el perfil, decía "no hay parámetros de
    // aceptación cargados" aunque SÍ los hubiera (el owner lo vio
    // así). Ahora el texto dice QUÉ FALTÓ: la empresa, los parámetros
    // o el informe.
    var empresaResuelta = null;   // null = todavía no se sabe
    var textoFaltaVeredicto = function () {
      if (empresaResuelta === false) {
        return 'No se pudo identificar la empresa activa, así que la app no pudo calcular el veredicto: cerrá la app, abrila de nuevo y soltá el informe otra vez. El veredicto también lo podés decidir vos.';
      }
      if (estadoPerfil === 'con') {
        return 'Hay parámetros de aceptación guardados, pero este informe no se pudo evaluar (ningún criterio aplica a sus resultados): el veredicto lo decide la persona.';
      }
      if (estadoPerfil === 'sin') {
        return 'Todavía no hay parámetros de aceptación para esta empresa (botón "Parámetros de aceptación"): el veredicto lo decide la persona.';
      }
      return 'La app todavía no pudo calcular el veredicto con los parámetros guardados: revisá los datos y decidí el veredicto.';
    };
    var pintarAvisoSinPerfil = function () {
      if (!avisoSinPerfil) return;
      // Hay propuesta: no hay nada que avisar.
      if (evaluacionVista) { avisoSinPerfil.hidden = true; return; }
      // Todavía no se leyó el informe: no se puede afirmar nada.
      if (!informeLeido) { avisoSinPerfil.hidden = true; return; }
      if (empresaResuelta === false) {
        if (txtSinPerfil) txtSinPerfil.textContent = textoFaltaVeredicto();
        if (btnEscribir) btnEscribir.hidden = true;
      } else if (estadoPerfil === 'sin') {
        if (txtSinPerfil) txtSinPerfil.textContent = textoFaltaVeredicto();
        if (btnEscribir) btnEscribir.hidden = false;
      } else {
        if (txtSinPerfil) txtSinPerfil.textContent = textoFaltaVeredicto();
        if (btnEscribir) btnEscribir.hidden = true;
      }
      avisoSinPerfil.hidden = false;
    };
    if (btnEscribir) {
      btnEscribir.onclick = function () { self._modalPerfilAceptacion(); };
    }
    if (window.electronAPI.selLeerPerfilAceptacion) {
      window.electronAPI.selLeerPerfilAceptacion({
        empresaId: self.companyName,
        token: self._tokenSesion()
      }).then(function (r) {
        estadoPerfil = (r && r.success && r.data && r.data.perfil) ? 'con' : 'sin';
        pintarAvisoSinPerfil();
      }).catch(function () { });
    }
    // 📦1174 · Lo que se leyó del informe: se guarda tal cual (las 8
    // anclas, la experiencia, la fase) aunque el modal solo edite 3 filas.
    var leido = null;
    // 📦1175 · Lo que la app propuso (veredicto + motivo): si la persona no
    // lo cambia, el veredicto queda como 'del perfil'.
    var preSeleccion = null;
    // 📦1175 · La evaluacion que se mostro (la guarda el puente con el
    // veredicto para saber si salio del perfil o lo cambio la persona).
    var evaluacionGuardada = null;
    var drop = backdrop.querySelector('#selg-ps-drop');
    var archivoInput = backdrop.querySelector('#selg-ps-file');
    var dropMsg = backdrop.querySelector('#selg-ps-dropmsg');

    var leerArchivo = function (file) {
      if (!file) return;
      if (!/\.pdf$/i.test(file.name || '')) {
        dropMsg.hidden = false;
        dropMsg.textContent = 'El informe tiene que ser un PDF.';
        return;
      }
      dropMsg.hidden = false;
      dropMsg.textContent = 'Leyendo ' + file.name + '...';
      var lector = new FileReader();
      lector.onload = async function () {
        var bytes = new Uint8Array(lector.result);
        // 📦1175 · La EMPRESA viaja con el canal: los parametros de
        // aceptacion son globales POR EMPRESA y sin ella el puente no
        // resuelve el perfil vigente -> no hay veredicto que proponer.
        var r = await window.electronAPI.selLeerPruebaPsicoPdf({
          bytes: bytes, nombre: file.name,
          empresaId: self.companyName
        });
        if (!r || !r.success) {
          dropMsg.textContent = (r && r.error && r.error.message) || 'No se pudo leer el informe.';
          return;
        }
        // El canal devuelve la ENVOLTURA {datos, avisos, evaluacion}: lo que
        // llena el formulario son los DATOS, no la envoltura. Sin esto, el
        // formulario salia VACIO (no habia disc ni anclas que leer).
        var env = r.data || {};
        leido = env.datos || {};
        var avisoNombre = self._llenarDesdeInforme(backdrop, leido, a);
        var listaAvisos = env.avisos || r.avisos || [];
        var avisos = listaAvisos.length ? listaAvisos.join(' ') : '';
        // 📦1175 · La evaluacion contra los parametros de aceptacion: la app
        // PRE-SELECTEA el veredicto y escribe el motivo. La persona confirma
        // (o lo cambia: si lo cambia, queda como decision manual).
        var evaluacion = env.evaluacion || null;
        evaluacionVista = evaluacion;
        // 📦1175h · Si el puente no pudo identificar la empresa, lo dice:
        // el mensaje del informe tiene que poder contarlo.
        empresaResuelta = (env.empresaResuelta === false) ? false : true;
        informeLeido = true;
        pintarAvisoSinPerfil();
        if (evaluacion) {
          var selVeredicto = backdrop.querySelector('#selg-ps-veredicto');
          var selMotivo = backdrop.querySelector('#selg-ps-motivo');
          if (selVeredicto) selVeredicto.value = evaluacion.cumple ? 'pasa' : 'no_pasa';
          // 📦1175 · El veredicto es un DESPLEGABLE PROPIO: el <select>
          // oculto guarda el valor, pero lo que se ve es el BOTON. Poner
          // el valor NO alcanza: hay que refrescar el texto del boton (si
          // no, el modal seguia diciendo "Elegi una opcion" con el
          // veredicto ya puesto: asi lo vio el owner en la app real).
          var ddVeredicto = backdrop.querySelector('[data-selg-dd="selg-ps-veredicto"]');
          if (ddVeredicto) self._actualizarLabelSelg(ddVeredicto);
          if (selMotivo) selMotivo.value = evaluacion.motivo || '';
          evaluacionGuardada = evaluacion;
          preSeleccion = {
            veredicto: evaluacion.cumple ? 'pasa' : 'no_pasa',
            motivo: evaluacion.motivo || ''
          };
        }
        var textoPerfil = evaluacion
          ? (' Perfil de aceptación (v' + (evaluacion.perfilVersion == null ? '?' : evaluacion.perfilVersion) +
              '): ' + (evaluacion.cumple ? 'cumple' : 'no cumple') + '. Revisalo y confirmá.')
          : (' ' + textoFaltaVeredicto());
        dropMsg.textContent = (avisos ? avisos + ' ' : '') +
          'Informe leído: revisá los datos y completá el veredicto.' +
          textoPerfil +
          (avisoNombre ? ' ' + avisoNombre : '');
      };
      lector.onerror = function () {
        dropMsg.textContent = 'No se pudo leer el archivo.';
      };
      lector.readAsArrayBuffer(file);
    };

    if (drop) {
      ['dragenter', 'dragover'].forEach(function (ev) {
        drop.addEventListener(ev, function (e) {
          e.preventDefault();
          e.stopPropagation();
          drop.classList.add('is-drag');
        });
      });
      ['dragleave', 'dragend'].forEach(function (ev) {
        drop.addEventListener(ev, function () { drop.classList.remove('is-drag'); });
      });
      drop.addEventListener('drop', function (e) {
        e.preventDefault();
        e.stopPropagation();
        drop.classList.remove('is-drag');
        var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        leerArchivo(f);
      });
      drop.addEventListener('click', function () { if (archivoInput) archivoInput.click(); });
      drop.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (archivoInput) archivoInput.click();
        }
      });
    }
    if (archivoInput) {
      archivoInput.addEventListener('change', function () {
        var f2 = archivoInput.files && archivoInput.files[0];
        if (f2) leerArchivo(f2);
      });
    }

    backdrop.querySelector('[data-action="save"]').onclick = async function () {
      var datos = {
        id: id,
        token: self._tokenSesion(),
        experiencia: (leido && leido.experiencia) || null,
        fase: (leido && leido.fase) || null,
        nombreInforme: (leido && leido.nombre) || null,
        anclasInforme: (leido && leido.anclas) || [],
        fecha: backdrop.querySelector('#selg-ps-fecha').value,
        proveedor: backdrop.querySelector('#selg-ps-proveedor').value,
        perfil: backdrop.querySelector('#selg-ps-perfil').value,
        disc: {
          d: backdrop.querySelector('#selg-ps-d').value,
          i: backdrop.querySelector('#selg-ps-i').value,
          s: backdrop.querySelector('#selg-ps-s').value,
          c: backdrop.querySelector('#selg-ps-c').value
        },
        dominantes: backdrop.querySelector('#selg-ps-dominantes').value,
        patron: backdrop.querySelector('#selg-ps-patron').value,
        anclas: [0, 1, 2].map(function (i) {
          return {
            nombre: backdrop.querySelector('#selg-ps-an-n' + i).value,
            puntaje: backdrop.querySelector('#selg-ps-an-p' + i).value,
            nivel: backdrop.querySelector('#selg-ps-an-v' + i).value
          };
        }),
        veredicto: backdrop.querySelector('#selg-ps-veredicto').value,
        motivo: backdrop.querySelector('#selg-ps-motivo').value,
        // 📦1175 · La evaluacion que se mostro: el puente deduce de aca si
        // el veredicto salio del perfil o lo cambio la persona.
        evaluacion: evaluacionGuardada
      };
      var r = await window.electronAPI.selGuardarPruebaPsico(datos);
      if (!r || !r.success) {
        var err = (r && r.error && r.error.extra && r.error.extra.errores) || {};
        caja.hidden = false;
        caja.textContent = Object.keys(err).length
          ? Object.keys(err).map(function (k) { return err[k]; }).join(' ')
          : ((r && r.error && r.error.message) || 'No se pudo guardar el resultado.');
        return;
      }
      cerrar();
      await self._abrirExpediente(id, self._filaOrigen);
      // 📦1219 · El veredicto EJECUTA la etapa "Apto por definir": APTO deja
      // el apto definido (el proceso sigue al paso 5) y NO APTO lo marca y
      // termina el proceso aqui, con el motivo del informe como nota.
      var autoPsico = r.data && r.data.aptoAutomatico;
      self._ok(autoPsico && autoPsico.decision === 'no_apto'
        ? 'Resultado NO APTO: el apto quedó marcado como NO APTO y el proceso terminó en el paso 4 (Apto por definir).'
        : (autoPsico && autoPsico.decision === 'apto'
          ? 'Resultado de la prueba guardado: el apto quedó definido (' + (autoPsico.resultado || 'APTO') +
            ') y el proceso sigue al paso 5 (Exámenes médicos).'
          : ((r.data && r.data.noContinua)
            ? 'Resultado guardado: el proceso ya estaba cerrado como "No continúa".'
            : 'Resultado de la prueba guardado')));
    };
  }

  // 📦1174 · Llena el formulario con lo que trae el informe. NO decide nada:
  // si el nombre del informe NO es el del aspirante, lo avisa (puede ser el
  // informe de otra persona).
  _llenarDesdeInforme(backdrop, d, a) {
    var self = this;
    // Se acepta la envoltura o los datos sueltos: el canal devuelve
    // {datos, avisos} y el formulario se llena con los DATOS.
    if (d && d.datos) d = d.datos;
    var set = function (sel, valor) {
      var el = backdrop.querySelector(sel);
      if (el && valor !== null && valor !== undefined && String(valor) !== '') {
        el.value = String(valor);
      }
    };
    if (d.proveedor) set('#selg-ps-proveedor', d.proveedor);
    if (d.dominantes) set('#selg-ps-dominantes', d.dominantes);
    if (d.patron) set('#selg-ps-patron', d.patron);

    var selPerfil = backdrop.querySelector('#selg-ps-perfil');
    var pintarDisc = function () {
      var p = selPerfil ? selPerfil.value : 'laboral';
      if (!d.disc) return;
      ['d', 'i', 's', 'c'].forEach(function (k) {
        var el = backdrop.querySelector('#selg-ps-' + k);
        // El informe trae los TRES perfiles de cada dimension
        // (disc[dimensión][perfil].valor); un valor suelto tambien vale.
        var bruto = d.disc[k];
        if (!bruto) return;
        var del = (typeof bruto === 'object') ? bruto[p] : bruto;
        var valor = (del && typeof del === 'object') ? del.valor : del;
        if (el && valor !== null && valor !== undefined && String(valor) !== '') {
          el.value = String(valor);
        }
      });
    };
    pintarDisc();
    if (selPerfil) selPerfil.addEventListener('change', pintarDisc);

    // Solo las anclas con nombre conocido ocupan una fila.
    var anclas = (d.anclas || []).filter(function (an) {
      return an && an.nombre;
    }).slice(0, 3);
    anclas.forEach(function (an, i) {
      set('#selg-ps-an-n' + i, an.nombre);
      set('#selg-ps-an-p' + i, an.puntaje);
      set('#selg-ps-an-v' + i, an.nivel);
    });

    // El nombre del informe tiene que ser el del aspirante.
    var cmp = function (s) {
      return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .toUpperCase().replace(/\s+/g, ' ').trim();
    };
    if (d.nombre && cmp(d.nombre) !== cmp(a.nombre)) {
      return 'Ojo: el informe es de "' + d.nombre + '", no de ' + (a.nombre || 'este aspirante') + '.';
    }
    return '';
  }

  // 📦1175 · Los PARÁMETROS DE ACEPTACIÓN: los criterios con los que la app
  // propone el veredicto de la prueba psicotécnica. Son GLOBALES por
  // empresa (no por cargo) y cada guardado es una VERSIÓN NUEVA: la
  // anterior queda de histórico y la decisión de un proceso conserva el
  // perfil con el que se tomó.
  //
  /** 📦1175 · La ayuda de cada criterio: un "?" que despliega la
   *  explicación DEBAJO del campo. Solo una a la vez: al abrir otra
   *  se cierra la que estaba abierta. */
  _initAyudasPerfil(backdrop) {
    var cerrar = function () {
      var abiertos = backdrop.querySelectorAll('.selg-pf__ayuda--visible');
      for (var i = 0; i < abiertos.length; i++) {
        abiertos[i].classList.remove('selg-pf__ayuda--visible');
        abiertos[i].setAttribute('aria-hidden', 'true');
      }
      var botones = backdrop.querySelectorAll('.selg-pf__ayuda-btn');
      for (var j = 0; j < botones.length; j++) {
        botones[j].setAttribute('aria-expanded', 'false');
      }
    };
    // 📦1175 · El listener va en FASE DE CAPTURA (el true del final): el
    // rótulo del desplegable es el <label> que contiene el "?", y su
    // listener corta la propagación para abrir el menú sin que el clic
    // llegue al documento. En la fase normal el clic del "?" se moría
    // ahí y la ayuda NUNCA se abría.
    backdrop.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('.selg-pf__ayuda-btn') : null;
      if (!btn) return;
      // El botón está dentro del <label>: sin esto el click activaría
      // el campo de al lado (y abriría el desplegable).
      e.preventDefault();
      e.stopPropagation();
      var destino = btn.getAttribute('data-selg-pf-ayuda-btn');
      var panel = backdrop.querySelector('[data-selg-pf-ayuda="' + destino + '"]');
      if (!panel) return;
      var texto = btn.getAttribute('data-selg-pf-ayuda-txt') || '';
      // Si el panel ya está abierto CON ESTE texto, el clic lo cierra.
      var mismo = panel.classList.contains('selg-pf__ayuda--visible') &&
        panel.getAttribute('data-selg-pf-ayuda-txt') === texto;
      cerrar();
      if (!mismo) {
        panel.textContent = texto;
        panel.setAttribute('data-selg-pf-ayuda-txt', texto);
        panel.classList.add('selg-pf__ayuda--visible');
        panel.setAttribute('aria-hidden', 'false');
        btn.setAttribute('aria-expanded', 'true');
      }
    }, true);
  }

  // La app NO decide: compara el informe con los criterios y SUGIERE el
  // veredicto con su motivo. La persona confirma (o lo cambia).
  _modalPerfilAceptacion() {
    var self = this;
    var nivelesDisc = ['Bajo', 'Medio', 'Alto', 'Muy alto'];
    var nivelesAncla = ['Bajo', 'Moderado', 'Alto', 'Muy alto'];
    var dims = [
      { clave: 'd', nombre: 'Dominancia' },
      { clave: 'i', nombre: 'Influencia' },
      { clave: 's', nombre: 'Serenidad' },
      { clave: 'c', nombre: 'Cumplimiento' }
    ];
    var opcionNivel = function (lista, sel) {
      return '<option value="">— sin límite —</option>' + lista.map(function (n) {
        return '<option value="' + n + '"' + (sel === n ? ' selected' : '') + '>' + n + '</option>';
      }).join('');
    };

    var wrap = document.createElement('div');
    wrap.innerHTML = '<div class="selg-modal-backdrop" id="selg-backdrop">' +
      '<div class="ct-modal selg-modal selg-modal--psico" role="dialog" aria-modal="true">' +
        '<div class="ct-modal__head"><div>' +
          '<h2 class="ct-modal__title">Parámetros de aceptación</h2>' +
          '<p class="ct-modal__sub" id="selg-pf-sub">Cargando…</p>' +
        '</div><button class="ct-modal__close" type="button" aria-label="Cerrar">×</button></div>' +
        '<div class="ct-modal__body" id="selg-pf-body"><p class="selg-aviso">Cargando los parámetros…</p></div>' +
        '<div class="ct-modal__foot">' +
          '<button class="ct-btn ct-btn--ghost" type="button" data-action="close">Cancelar</button>' +
          '<button class="ct-btn ct-btn--primary" type="button" data-action="save">Guardar parámetros</button>' +
        '</div>' +
      '</div></div>';
    var backdrop = wrap.firstChild;
    document.body.appendChild(backdrop);
    var cerrar = function () { if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop); };
    backdrop.querySelector('.ct-modal__close').onclick = cerrar;
    backdrop.querySelector('[data-action="close"]').onclick = cerrar;
    backdrop.onclick = function (e) { if (e.target === backdrop) cerrar(); };

    var cuerpo = backdrop.querySelector('#selg-pf-body');
    var sub = backdrop.querySelector('#selg-pf-sub');

    // 📦1175 · Un campo de texto con su ayuda. El <p> de la ayuda va
    // FUERA del <label> (un <p> dentro de un <label> no es válido):
    // por eso el campo pasa a ser un <div class="selg-field"> con el
    // rótulo en un <label for>.
    var campoTexto = function (id, rotulo, maxlength, placeholder, valor, ayuda) {
      return '<div class="selg-field">' +
        '<label class="selg-field__rot" for="' + id + '">' +
          '<button type="button" class="selg-pf__ayuda-btn" data-selg-pf-ayuda-btn="' + id + '" ' +
            'data-selg-pf-ayuda-txt="' + self._escHtml(ayuda) + '" ' +
            'aria-expanded="false" aria-label="Qué mide este criterio y qué espera">?</button>' + rotulo + '</label>' +
        '<input type="text" id="' + id + '" maxlength="' + maxlength + '" placeholder="' +
          self._escHtml(placeholder) + '" value="' + self._escHtml(valor || '') + '" />' +
        '<p class="selg-pf__ayuda" data-selg-pf-ayuda="' + id + '" aria-hidden="true"></p>' +
      '</div>';
    };
    // 📦1175 · El texto de la ayuda de un mínimo o un máximo del DISC.
    var ayudaNivel = function (d, tipo) {
      var desc = SELG_AYUDA[d.clave] || '';
      var dim = d.nombre + ' (' + d.clave.toUpperCase() + ')';
      if (tipo === 'max') {
        return 'Es el nivel MÁXIMO que no puede superar en ' + dim + ': ' + desc +
          '. Sirve para descartar los extremos altos.';
      }
      return 'Es el nivel MÍNIMO que tiene que alcanzar en ' + dim + ': ' + desc +
        '. Si el informe no trae ese dato, el criterio queda sin dato y NO cuenta como incumplimiento.';
    };

    var pintar = function (perfil) {
      var p = perfil || {};
      var min = p.discMin || {};
      var max = p.discMax || {};
      var anclas = p.anclasMin || [];
      sub.textContent = p.version
        ? ('Perfil vigente: v' + p.version + ' · cada guardado crea una versión nueva.')
        : 'Sin parámetros: el veredicto de la prueba siempre es manual.';
      cuerpo.innerHTML = '<p class="selg-aviso selg-aviso--info">La app <b>no decide</b>: compara el informe con estos criterios y <b>sugiere</b> el veredicto con su motivo. Vos lo confirmás (o lo cambiás). Los criterios se escriben con los <b>niveles</b> del informe. Cada criterio tiene un <b>?</b> con su explicación.</p>' +
        // 📦1175 · Los <select> del perfil y del DISC usan el DESPLEGABLE
        // PROPIO (el nativo queda oculto y es la fuente de verdad): un
        // <select> con la clase selg-dd__native SIN su boton no se ve y el
        // criterio no se puede elegir. Lo cazó la maqueta.
        self._campoLista('selg-pf-perfil', 'Perfil DISC que se evalúa',
          p.perfilDisc || 'laboral',
          '<select id="selg-pf-perfil" class="selg-dd__native">' +
            ['personal', 'laboral', 'combinado'].map(function (x) {
              return '<option value="' + x + '"' + (p.perfilDisc === x ? ' selected' : '') + '>' + x + '</option>';
            }).join('') +
          '</select>', SELG_AYUDA.perfil, 'selg-pf-perfil', 'selg-pf-perfil') +
        '<div class="selg-psico__campos">' +
          dims.map(function (d) {
            var rotulo = d.nombre + ' (' + d.clave.toUpperCase() + ')';
            return self._campoLista('selg-pf-min-' + d.clave, rotulo + ' mínimo',
                min[d.clave] || '— sin límite —',
                '<select id="selg-pf-min-' + d.clave + '" class="selg-dd__native">' +
                  opcionNivel(nivelesDisc, min[d.clave]) + '</select>',
                ayudaNivel(d, 'min'), 'selg-pf-dimensiones') +
              self._campoLista('selg-pf-max-' + d.clave, rotulo + ' máximo',
                max[d.clave] || '— sin límite —',
                '<select id="selg-pf-max-' + d.clave + '" class="selg-dd__native">' +
                  opcionNivel(nivelesDisc, max[d.clave]) + '</select>',
                ayudaNivel(d, 'max'), 'selg-pf-dimensiones');
          }).join('') +
        '</div>' +
        '<p class="selg-pf__ayuda selg-pf__ayuda--ancho" data-selg-pf-ayuda="selg-pf-dimensiones" aria-hidden="true"></p>' +
        '<div class="selg-psico__anclasform"><span>' +
          '<button type="button" class="selg-pf__ayuda-btn" data-selg-pf-ayuda-btn="selg-pf-anclas" ' +
            'data-selg-pf-ayuda-txt="' + self._escHtml(SELG_AYUDA.anclas) + '" ' +
            'aria-expanded="false" aria-label="Qué mide este criterio y qué espera">?</button>' +
          'Anclas con nivel mínimo</span>' +
          [0, 1, 2].map(function (i) {
            var an = anclas[i] || {};
            return '<div class="selg-psico__ancla selg-psico__ancla--perfil">' +
              '<input type="text" id="selg-pf-an-n' + i + '" maxlength="60" placeholder="Ancla (ej. Servicio-Dedicación)" value="' + self._escHtml(an.nombre || '') + '" />' +
              '<select id="selg-pf-an-v' + i + '">' + opcionNivel(nivelesAncla, an.nivel) + '</select>' +
            '</div>';
          }).join('') +
          '<p class="selg-pf__ayuda" data-selg-pf-ayuda="selg-pf-anclas" aria-hidden="true"></p>' +
        '</div>' +
        campoTexto('selg-pf-domreq', 'Dimensiones dominantes exigidas (D, I, S, C)', 30, 'S, C',
          (p.dominantesReq || []).join(', '), SELG_AYUDA.domreq) +
        campoTexto('selg-pf-domexc', 'Dimensiones dominantes excluidas', 30, 'D',
          (p.dominantesExcl || []).join(', '), SELG_AYUDA.domexc) +
        campoTexto('selg-pf-patron', 'Patrón clásico admitido', 120, 'Perfeccionista',
          (p.patronReq || []).join(', '), SELG_AYUDA.patron) +
        campoTexto('selg-pf-nota', 'Por qué se escribieron estos criterios (opcional)', 280,
          'Criterios acordados con la gerencia.', p.nota, SELG_AYUDA.nota) +
        '<p class="selg-aviso" id="selg-pf-errores" hidden></p>';
    };

    window.electronAPI.selLeerPerfilAceptacion({
      empresaId: this.companyName,
      token: this._tokenSesion()
    }).then(function (r) {
      if (!r || !r.success) {
        cuerpo.innerHTML = '<p class="selg-aviso selg-aviso--error">' +
          self._escHtml((r && r.error && r.error.message) || 'No se pudieron leer los parámetros.') + '</p>';
        return;
      }
      pintar(r.data && r.data.perfil ? r.data.perfil : null);
      // 📦1175 · Los desplegables del modal se pintan DENTRO del modal: se
      // enganchan recien despues de dibujarlos (si no, el menu no abre).
      self._initSelgPickers(backdrop);
      // 📦1175 · Y despues la ayuda de cada criterio (el "?" que la abre).
      self._initAyudasPerfil(backdrop);
    });

    backdrop.querySelector('[data-action="save"]').onclick = async function () {
      var leer = function (sel) {
        var el = backdrop.querySelector(sel);
        return el ? el.value : '';
      };
      var discMin = {};
      var discMax = {};
      dims.forEach(function (d) {
        var mn = leer('#selg-pf-min-' + d.clave);
        var mx = leer('#selg-pf-max-' + d.clave);
        if (mn) discMin[d.clave] = mn;
        if (mx) discMax[d.clave] = mx;
      });
      var anclas = [0, 1, 2].map(function (i) {
        return { nombre: leer('#selg-pf-an-n' + i), nivel: leer('#selg-pf-an-v' + i) };
      }).filter(function (a) { return a.nombre && a.nivel; });
      var letras = function (txt) {
        return String(txt || '').toUpperCase().split(/[,\s]+/).filter(function (x) {
          return ['D', 'I', 'S', 'C'].indexOf(x) >= 0;
        });
      };
      var patrones = leer('#selg-pf-patron').split(',').map(function (x) {
        return x.trim();
      }).filter(function (x) { return !!x; });
      var r = await window.electronAPI.selGuardarPerfilAceptacion({
        empresaId: self.companyName,
        token: self._tokenSesion(),
        perfilDisc: leer('#selg-pf-perfil'),
        discMin: discMin,
        discMax: discMax,
        anclasMin: anclas,
        dominantesReq: letras(leer('#selg-pf-domreq')),
        dominantesExcl: letras(leer('#selg-pf-domexc')),
        patronReq: patrones,
        nota: leer('#selg-pf-nota')
      });
      if (!r || !r.success) {
        var err = (r && r.error && r.error.extra && r.error.extra.errores) || {};
        var caja = backdrop.querySelector('#selg-pf-errores');
        caja.hidden = false;
        caja.textContent = Object.keys(err).length
          ? Object.keys(err).map(function (k) { return err[k]; }).join(' ')
          : ((r && r.error && r.error.message) || 'No se pudieron guardar los parámetros.');
        return;
      }
      cerrar();
      self._ok('Parámetros de aceptación guardados (v' + (r.data && r.data.version) + ')');
    };
  }
  _modalNoContinua(id) {
    var self = this;
    var a = this._buscarEnVista(id);
    if (!a) return;
    var html = '<div class="selg-modal-backdrop" id="selg-backdrop">' +
      '<div class="ct-modal selg-modal selg-modal--sm" role="dialog" aria-modal="true">' +
        '<div class="ct-modal__head"><div><h2 class="ct-modal__title">No continúa</h2>' +
        '<p class="ct-modal__sub">' + this._escHtml(a.nombre || '') + '</p></div>' +
        '<button class="ct-modal__close" type="button" aria-label="Cerrar">×</button></div>' +
        '<div class="ct-modal__body">' +
          '<p class="selg-aviso selg-aviso--info">El proceso se cierra y sale del tablero, pero el aspirante conserva todo su historial. Podés reabrirlo.</p>' +
          '<label class="selg-field"><span>Motivo (obligatorio)</span>' +
            '<textarea id="selg-nc-motivo" rows="3" maxlength="280" placeholder="Por qué no continúa."></textarea></label>' +
          '<p class="selg-aviso" id="selg-nc-errores" hidden></p>' +
        '</div>' +
        '<div class="ct-modal__foot">' +
          '<button class="ct-btn ct-btn--ghost" type="button" data-action="close">Cancelar</button>' +
          '<button class="ct-btn ct-btn--primary" type="button" data-action="save">Cerrar el proceso</button>' +
        '</div>' +
      '</div></div>';

    var wrap = document.createElement('div');
    wrap.innerHTML = html;
    var backdrop = wrap.firstChild;
    document.body.appendChild(backdrop);
    var cerrar = function () { if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop); };
    backdrop.querySelector('.ct-modal__close').onclick = cerrar;
    backdrop.querySelector('[data-action="close"]').onclick = cerrar;
    backdrop.onclick = function (e) { if (e.target === backdrop) cerrar(); };

    var caja = backdrop.querySelector('#selg-nc-errores');
    backdrop.querySelector('[data-action="save"]').onclick = async function () {
      var r = await window.electronAPI.selMarcarNoContinua({
        id: id,
        motivo: backdrop.querySelector('#selg-nc-motivo').value,
        token: self._tokenSesion()
      });
      if (!r || !r.success) {
        var err = (r && r.error && r.error.extra && r.error.extra.errores) || {};
        caja.hidden = false;
        caja.textContent = Object.keys(err).length
          ? Object.keys(err).map(function (k) { return err[k]; }).join(' ')
          : ((r && r.error && r.error.message) || 'No se pudo cerrar el proceso.');
        return;
      }
      cerrar();
      await self._abrirExpediente(id, self._filaOrigen);
      self._ok('Proceso cerrado como "No continúa"');
    };
  }

  // Reabrir devuelve el proceso al tablero. El cierre queda en la línea de tiempo.
  _reabrir(id) {
    var self = this;
    var a = this._buscarEnVista(id);
    if (!a) return;
    this._confirmar('¿Reabrir el proceso de ' + (a.nombre || 'este aspirante') +
      '? Volverá al tablero con todo su historial.', async function () {
      var r = await window.electronAPI.selReabrirProceso({ id: id, token: self._tokenSesion() });
      if (!r || !r.success) {
        self._error((r && r.error && r.error.message) || 'No se pudo reabrir el proceso.');
        return;
      }
      await self._abrirExpediente(id, self._filaOrigen);
      self._ok('Proceso reabierto');
    });
  }

  // ═══════════════════════════════════════════════════════════════════
  // MUTACIONES (cap. 7.1)
  // ═══════════════════════════════════════════════════════════════════

  async _avanzar(id, etapa, estado, fecha, resultado, nota, hora, examenMedico) {
    var self = this;
    var r = await window.electronAPI.selRegistrarAvance({
      id: id, etapa: etapa, estado: estado, fecha: fecha,
      // 📦1216 · La hora opcional del hecho (p. ej. la de la entrevista).
      hora: hora || null,
      resultado: resultado, nota: nota,
      // 📦1220 · La evidencia del examen médico leído (la que se adjunta al
      // cerrar la etapa Exámenes médicos).
      examenMedico: examenMedico || null,
      // 📦1219 · El token deja registro de quien cerro el proceso por NO APTO.
      token: self._tokenSesion()
    });
    if (!r || !r.success) {
      this._error(r && r.error ? r.error.message : 'No se pudo registrar el avance.');
      return;
    }
    var avisos = (r.data && r.data.advertencias) || [];
    await this._cargar();
    if (this.seleccionado) {
      var d = await this._cargar({ eventosDe: this.seleccionado });
      var a = this.aspirantes.filter(function (x) { return x.id === id; })[0];
      if (a) this._renderExpediente(a, (d && d.eventos) || []);
    }
    // 📦1219 · La etapa "Apto por definir" se ejecuto sola con el resultado
    // de las pruebas: el proceso sigue (apto) o se cerro aqui (no apto).
    var auto = r.data && r.data.aptoAutomatico;
    if (auto && auto.decision === 'no_apto') {
      this._ok('Resultado NO APTO: el apto quedó marcado como NO APTO y el proceso terminó en el paso 4 (Apto por definir).');
      return;
    }
    if (auto && auto.decision === 'apto') {
      if (avisos.length) {
        if (this._toast.warning) this._toast.warning(avisos.join(' '));
      } else {
        this._ok('Pruebas cerradas: el apto quedó definido (' + (auto.resultado || 'APTO') +
          ') y el proceso sigue al paso 5 (Exámenes médicos).');
      }
      return;
    }
    // 📦1226 · Cerrar "Contratado" arranca el proceso de Contratación: el
    // puente ya lo creó y la vista lo dice (con el paso en el que quedó).
    var ct = r.data && r.data.contratacion;
    if (ct && ct.creada) {
      this._ok('Contratación iniciada: el proceso ya está en la pestaña Contratación ' +
        '(Paso ' + (ct.pasoActual || 1) + '/6 · Memo / Correo).');
      return;
    }
    if (ct && ct.motivo === 'CEDULA_DUPLICADA') {
      if (this._toast.warning) {
        this._toast.warning(ct.mensaje || 'La cédula ya tiene un trabajador activo.');
      }
      return;
    }
    if (avisos.length) {
      if (this._toast.warning) this._toast.warning(avisos.join(' '));
    } else {
      this._ok('Avance registrado: ' + self._etiquetaEtapa(etapa));
    }
  }

  _etiquetaEtapa(etapa) {
    return {
      // 📦1210 · Las 6 etapas del flujo. La etiqueta "Por contactar" se fue
      // con la etapa: el paso 2 del proceso es la entrevista.
      memo: 'Memo por recibir', entrevista: 'Entrevista', pruebas: 'Pruebas',
      apto: 'Apto por definir', examenes: 'Exámenes médicos',
      contratacion: 'Contratado'
    }[etapa] || etapa;
  }

  // ═══════════════════════════════════════════════════════════════════
  // MODALES
  // ═══════════════════════════════════════════════════════════════════

  _modalAvance(id) {
    var self = this;
    var a = this.aspirantes.filter(function (x) { return x.id === id; })[0];
    if (!a) return;
    var etapas = ETAPAS_FLUJO;
    // 📦1212 · El estado se elige con palabras y el principal va primero:
    // antes se leía "realizado" en crudo y no se sabía si avanzaba o no.
    var estados = [
      { v: 'realizado', t: 'Realizado · completa la etapa y avanza' },
      { v: 'en_curso', t: 'En curso · se está haciendo' },
      { v: 'programado', t: 'Programado · queda agendado para la fecha' },
      { v: 'pendiente', t: 'Pendiente · sin hacer' }
    ];
    var pasoActual = ETAPAS_FLUJO.indexOf(a.etapaActual) + 1;
    var subtitulo = this._escHtml(a.nombre || '') +
      (pasoActual > 0
        ? ' · Paso ' + pasoActual + ' de ' + ETAPAS_FLUJO.length + ' · ' +
          this._escHtml(this._etiquetaEtapa(a.etapaActual))
        : '');
    this._confirmado = false;

    var html = '<div class="selg-modal-backdrop" id="selg-backdrop">' +
      '<div class="ct-modal selg-modal" role="dialog" aria-modal="true" aria-labelledby="selg-modal-titulo">' +
        '<div class="ct-modal__head"><div>' +
          '<h2 class="ct-modal__title" id="selg-modal-titulo">Registrar avance</h2>' +
          '<p class="ct-modal__sub">' + subtitulo + '</p>' +
        '</div><button class="ct-modal__close" type="button" aria-label="Cerrar">×</button></div>' +
        '<div class="ct-modal__body">' +
          this._campoLista('selg-av-etapa', 'Etapa del proceso', 'Etapa',
            '<select id="selg-av-etapa" class="selg-dd__native">' +
              etapas.map(function (e, i) {
                return '<option value="' + e + '"' + (e === a.etapaActual ? ' selected' : '') + '>' +
                  (i + 1) + ' · ' + self._escHtml(self._etiquetaEtapa(e)) + '</option>';
              }).join('') +
            '</select>') +
          this._campoLista('selg-av-estado', 'Estado', 'Estado',
            '<select id="selg-av-estado" class="selg-dd__native">' +
              estados.map(function (e) {
                return '<option value="' + e.v + '"' + (e.v === 'realizado' ? ' selected' : '') + '>' +
                  self._escHtml(e.t) + '</option>';
              }).join('') +
            '</select>') +
          '<p class="selg-av-preview selg-aviso selg-aviso--info" id="selg-av-preview" aria-live="polite"></p>' +
          // 📦1216 · La fecha y la hora del hecho comparten fila y quedan
          // alineadas: la hora es la de la entrevista (o del hecho, si la
          // etapa elegida es otra).
          '<div class="selg-av-fila">' +
            this._campoFecha('selg-av-fecha', 'Fecha del hecho', 'Seleccione...', this._hoyIso()) +
            this._campoHora('selg-av-hora', 'Hora de la entrevista', 'Sin hora', '') +
          '</div>' +
          '<label class="selg-field"><span id="selg-av-resultado-rot">Resultado (opcional)</span>' +
            '<input type="text" id="selg-av-resultado" maxlength="80" aria-required="false" placeholder="REALIZADO, CONTRATADO o el puntaje" /></label>' +
          '<label class="selg-field"><span>Nota (opcional)</span>' +
            '<textarea id="selg-av-nota" rows="3" maxlength="280"></textarea></label>' +
          // 📦1220 · La zona del examen medico: aparece SOLO cuando la etapa
          // elegida es "Exámenes médicos" (emergente, no es una seccion fija).
          '<div class="selg-exmed" id="selg-exmed" hidden>' +
            '<div class="selg-exmed__head">' +
              '<span class="selg-exmed__txt">' +
                '<span class="selg-exmed__t">Examen médico</span>' +
                '<span class="selg-exmed__s">Para cerrar esta etapa hay que leer el examen.</span>' +
              '</span>' +
              '<button class="selg-btn selg-btn--ghost selg-btn--sm" type="button" id="selg-exmed-btn">Leer el examen</button>' +
            '</div>' +
            '<p class="selg-aviso selg-aviso--info" id="selg-exmed-msg" hidden></p>' +
          '</div>' +
          '<p class="selg-aviso" id="selg-aviso" hidden></p>' +
        '</div>' +
        '<div class="ct-modal__foot">' +
          '<button class="ct-btn ct-btn--ghost" type="button" data-action="close">Cancelar</button>' +
          '<button class="ct-btn ct-btn--primary" type="button" data-action="save">Guardar</button>' +
        '</div>' +
      '</div></div>';

    var wrap = document.createElement('div');
    wrap.innerHTML = html;
    var backdrop = wrap.firstChild;
    document.body.appendChild(backdrop);

    var cerrar = function () { if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop); };
    var pedirCierre = function () { self._cerrarConPregunta(backdrop, cerrar); };
    backdrop.querySelector('.ct-modal__close').onclick = pedirCierre;
    backdrop.querySelector('[data-action="close"]').onclick = pedirCierre;
    backdrop.onclick = function (e) { if (e.target === backdrop) pedirCierre(); };

    // 📦1157 · El modal recién montado trae sus desplegables propios.
    self._initSelgPickers(backdrop);
    var nativoEtapa = backdrop.querySelector('#selg-av-etapa');
    var nativoEstado = backdrop.querySelector('#selg-av-estado');
    var preview = backdrop.querySelector('#selg-av-preview');
    // 📦1216 · El rotulo de la hora habla de la entrevista cuando esa es la
    // etapa elegida; en las demas etapas es la hora del hecho a secas.
    var rotuloHora = backdrop.querySelector('label[for="selg-av-hora"]');
    var pintarRotuloHora = function () {
      if (rotuloHora) {
        rotuloHora.textContent = nativoEtapa.value === 'entrevista'
          ? 'Hora de la entrevista' : 'Hora del hecho';
      }
    };
    pintarRotuloHora();
    nativoEtapa.addEventListener('change', pintarRotuloHora);
    // 📦1217 · El resultado deja de ser "opcional" cuando la etapa es
    // Pruebas y el estado es Realizado: ahi es obligatorio.
    var rotResultado = backdrop.querySelector('#selg-av-resultado-rot');
    var inputResultado = backdrop.querySelector('#selg-av-resultado');
    var pintarResultado = function () {
      var obligatorio = self._resultadoObligatorio(a, nativoEtapa.value, nativoEstado.value);
      if (rotResultado) {
        rotResultado.textContent = obligatorio
          ? 'Resultado de la prueba (obligatorio)' : 'Resultado (opcional)';
      }
      if (inputResultado) {
        inputResultado.setAttribute('aria-required', obligatorio ? 'true' : 'false');
        inputResultado.placeholder = nativoEtapa.value === 'pruebas'
          ? 'PASA, NO PASA o el puntaje'
          : 'REALIZADO, CONTRATADO o el puntaje';
      }
    };
    nativoEtapa.addEventListener('change', pintarResultado);
    nativoEstado.addEventListener('change', pintarResultado);
    pintarResultado();
    var pintarPreview = function () {
      var et = nativoEtapa.value;
      var es = nativoEstado.value;
      var idx = ETAPAS_FLUJO.indexOf(et);
      var etiq = self._etiquetaEtapa(et);
      var siguiente = idx >= 0 ? ETAPAS_FLUJO[idx + 1] : null;
      if (es === 'realizado') {
        preview.textContent = 'Al guardar: el estado de "' + etiq + '" pasa a Realizado' +
          (siguiente
            ? ' y el proceso avanza al paso ' + (idx + 2) + ' de ' + ETAPAS_FLUJO.length + ' · ' +
              self._etiquetaEtapa(siguiente) + '.'
            : ' y el proceso queda completo.');
        // 📦1219 · Cerrar Pruebas EJECUTA la etapa "Apto por definir": el
        // resultado de las pruebas la decide, sin que nadie la toque a mano.
        if (et === 'pruebas') {
          preview.textContent += ' El apto se define solo: si el resultado es APTO (o un puntaje), el proceso sigue al paso 5 (Exámenes médicos); si es NO APTO, el proceso termina aquí (paso 4).';
        }
        // 📦1220 · Cerrar Exámenes médicos exige LEER el examen.
        if (et === 'examenes') {
          preview.textContent += ' Para cerrarla hay que leer el examen (la remisión médica o el certificado de aptitud).';
        }
      } else {
        var tex = { en_curso: 'En curso', programado: 'Programado', pendiente: 'Pendiente' }[es] || es;
        preview.textContent = 'Al guardar: el estado de "' + etiq + '" pasa a ' + tex +
          '. El paso actual no cambia.';
      }
    };
    nativoEtapa.addEventListener('change', pintarPreview);
    nativoEstado.addEventListener('change', pintarPreview);
    pintarPreview();
    var aviso = backdrop.querySelector('#selg-aviso');
    var boton = backdrop.querySelector('[data-action="save"]');
    var campoFecha = backdrop.querySelector('#selg-av-fecha');
    // 📦1214 · Un avance no puede ser anterior a la fecha en que la etapa se
    // programo. El modal lo dice ANTES de guardar (el puente lo bloquea
    // igual: el modal es la ayuda, el puente es la puerta).
    var mostrarAviso = function (texto, esError) {
      aviso.hidden = false;
      aviso.className = 'selg-aviso' + (esError ? ' selg-aviso--error' : '');
      aviso.textContent = texto;
    };
    var revisarFecha = function () {
      var choca = self._conflictoFechaProgramada(a, nativoEtapa.value,
        nativoEstado.value, campoFecha.value);
      if (choca) {
        mostrarAviso(choca.mensaje, true);
      } else {
        aviso.hidden = true;
        aviso.textContent = '';
      }
    };
    campoFecha.addEventListener('change', revisarFecha);
    nativoEtapa.addEventListener('change', revisarFecha);
    nativoEstado.addEventListener('change', revisarFecha);
    revisarFecha();
    // 📦1220 · EL EXAMEN MÉDICO SE LEE. La zona aparece SOLO cuando la etapa
    // elegida es "Exámenes médicos" (emergente: no ocupa espacio en las demás
    // etapas) y la lectura es OBLIGATORIA para cerrar esa etapa: el modal lo
    // dice antes de guardar y el puente lo bloquea igual.
    var zonaExamen = backdrop.querySelector('#selg-exmed');
    var botonExamen = backdrop.querySelector('#selg-exmed-btn');
    var msgExamen = backdrop.querySelector('#selg-exmed-msg');
    var examenMedico = null;      // la evidencia que se acaba de leer
    var avisoExamen = '';         // el aviso si el documento no es del candidato
    var etapaExamenes = a.etapas && a.etapas.examenes;
    // Lo que YA tiene la etapa: si el examen se leyó antes, no se vuelve a pedir.
    var evidenciaPrevia = (etapaExamenes && etapaExamenes.examenMedico)
      ? etapaExamenes.examenMedico : null;
    var pintarExamen = function () {
      if (!zonaExamen) return;
      var esEtapa = nativoEtapa.value === 'examenes';
      zonaExamen.hidden = !esEtapa;
      if (!esEtapa) return;
      var ev = examenMedico || evidenciaPrevia;
      if (botonExamen) botonExamen.textContent = ev ? 'Volver a leer el examen' : 'Leer el examen';
      if (!msgExamen) return;
      msgExamen.hidden = false;
      if (avisoExamen) {
        msgExamen.className = 'selg-aviso selg-aviso--error';
        msgExamen.textContent = avisoExamen;
        return;
      }
      if (ev) {
        var tipo = ev.tipo === 'certificado' ? 'Certificado de aptitud' : 'Remisión médica';
        var partes = [];
        if (ev.nombre) partes.push(ev.nombre);
        if (ev.cedula) partes.push('CC ' + ev.cedula);
        if (ev.fecha) partes.push(ev.fecha);
        if (ev.concepto) partes.push('Concepto: ' + ev.concepto);
        msgExamen.className = 'selg-aviso selg-aviso--info';
        msgExamen.textContent = tipo + ' leído' + (partes.length ? ' · ' + partes.join(' · ') : '') +
          (examenMedico ? '.' : ' (ya estaba leído).');
      } else {
        msgExamen.className = 'selg-aviso selg-aviso--info';
        msgExamen.textContent = 'Para cerrar esta etapa hay que leer el examen: '
          + 'la remisión médica o el certificado de aptitud.';
      }
    };
    if (botonExamen) {
      botonExamen.onclick = async function () {
        if (!window.electronAPI || typeof window.electronAPI.selectPdfFile !== 'function') {
          mostrarAviso('No se encuentra el servicio de archivos.', true);
          return;
        }
        var sel = await window.electronAPI.selectPdfFile();
        var ruta = (sel && (sel.filePath || (sel.success && sel.data && sel.data.filePath))) ||
          (typeof sel === 'string' ? sel : null);
        if (!ruta) return;
        botonExamen.disabled = true;
        if (msgExamen) {
          msgExamen.hidden = false;
          msgExamen.className = 'selg-aviso selg-aviso--info';
          msgExamen.textContent = 'Leyendo el examen...';
        }
        var r = await window.electronAPI.selLeerExamenMedico({ pdfPath: ruta });
        botonExamen.disabled = false;
        if (!r || !r.success) {
          examenMedico = null;
          avisoExamen = '';
          pintarExamen();
          mostrarAviso((r && r.error && r.error.message) || 'No se pudo leer el examen.', true);
          return;
        }
        var env = r.data || {};
        examenMedico = env.examenMedico || null;
        avisoExamen = '';
        // 📦1220 · Si el documento NO es del candidato, se avisa: puede ser el
        // examen de otra persona (no se bloquea, pero no se oculta).
        if (examenMedico) {
          var cedulaAsp = String(a.cedula || '').replace(/\D/g, '');
          var cedulaDoc = String(examenMedico.cedula || '').replace(/\D/g, '');
          if (cedulaDoc && cedulaAsp && cedulaDoc !== cedulaAsp) {
            avisoExamen = 'CUIDADO: el documento es de la cédula ' + cedulaDoc +
              ' y el candidato es ' + cedulaAsp + '.';
          }
        }
        // El concepto del documento SUGIERE el resultado (la persona lo cambia).
        if (examenMedico && examenMedico.concepto && inputResultado && !inputResultado.value.trim()) {
          inputResultado.value = examenMedico.concepto;
        }
        pintarExamen();
      };
    }
    nativoEtapa.addEventListener('change', pintarExamen);
    nativoEstado.addEventListener('change', pintarExamen);
    pintarExamen();
    boton.onclick = function () {
      var etapa = nativoEtapa.value;
      var estado = nativoEstado.value;
      var fecha = backdrop.querySelector('#selg-av-fecha').value;
      var hora = backdrop.querySelector('#selg-av-hora').value;
      var resultado = backdrop.querySelector('#selg-av-resultado').value.trim();
      var nota = backdrop.querySelector('#selg-av-nota').value.trim();
      if (!fecha) { this._error('La fecha del hecho es obligatoria.'); return; }
      // 📦1217 · Cerrar Pruebas (y avanzar) SIN resultado no se guarda: el
      // modal lo dice antes y el puente lo bloquea igual.
      if (self._resultadoObligatorio(a, etapa, estado) && !resultado) {
        mostrarAviso('Para cerrar Pruebas y avanzar, registra el resultado de la prueba.', true);
        if (inputResultado) inputResultado.focus();
        return;
      }
      // 📦1220 · Cerrar Exámenes médicos (y avanzar) SIN leer el examen no se
      // guarda: el modal lo dice antes y el puente lo bloquea igual.
      if (self._examenMedicoObligatorio(a, etapa, estado) && !examenMedico && !evidenciaPrevia) {
        mostrarAviso('Para cerrar Exámenes médicos y avanzar, lee el examen (remisión o certificado de aptitud).', true);
        return;
      }
      // 📦1214 · Esto BLOQUEA (no es una advertencia): un avance anterior a la
      // fecha programada no se guarda. Para adelantarlo, primero se reprograma
      // la etapa con la fecha nueva.
      var choca = self._conflictoFechaProgramada(a, etapa, estado, fecha);
      if (choca) { mostrarAviso(choca.mensaje, true); return; }
      // Las advertencias del cap. 7.2 NO bloquean: se confirman y se sigue.
      var avisos = self._advertenciasTransicion(a, etapa, estado);
      if (avisos.length && !self._confirmado) {
        mostrarAviso(avisos.join(' '), false);
        self._confirmado = true;
        boton.textContent = 'Continuar';
        return;
      }
      cerrar();
      self._confirmado = false;
      self._avanzar(id, etapa, estado, fecha, resultado || null, nota || null, hora || null,
        examenMedico || null);
    }.bind(this);
  }

  // 📦1217 · Para cerrar la etapa Pruebas (y con eso avanzar) hace falta el
  // RESULTADO de la prueba: sin el, la linea de tiempo decia "Pruebas
  // REALIZADO" al lado de un informe que decia "Sin resultado registrado".
  // Si la etapa YA tiene un resultado (el veredicto de la prueba
  // psicotecnica), no se vuelve a pedir.
  _resultadoObligatorio(a, etapa, estado) {
    if (etapa !== 'pruebas' || estado !== 'realizado') return false;
    var et = a && a.etapas && a.etapas.pruebas;
    return !(et && et.resultado && String(et.resultado).trim());
  }

  // 📦1220 · Para cerrar la etapa Exámenes médicos (y con eso avanzar a
  // Contratación) hace falta LEER el examen: la remisión médica o el
  // certificado de aptitud. Si la etapa YA tiene la lectura, no se vuelve a
  // pedir (lo que ya está escrito no se borra); y si la etapa ya estaba
  // REALIZADA (las filas viejas), tampoco: solo se exige al cerrarla desde
  // ahora.
  _examenMedicoObligatorio(a, etapa, estado) {
    if (etapa !== 'examenes' || estado !== 'realizado') return false;
    var et = a && a.etapas && a.etapas.examenes;
    if (et && et.examenMedico) return false;
    if (et && et.estado === 'realizado') return false;
    return true;
  }

  // Las mismas dos advertencias del cap. 7.2 (el main las devuelve, pero el
  // modal las anticipa para no perder un clic).
  _advertenciasTransicion(a, etapa, estado) {
    var avisos = [];
    if (etapa === 'examenes' && (estado === 'realizado' || estado === 'en_curso') && a.aptoEstado !== 'contratado') {
      avisos.push('Sin APTO CONTRATADO: los exámenes suelen correr después de la aprobación. ¿Continuar?');
    }
    var ex = a.etapas && a.etapas.examenes;
    if (etapa === 'contratacion' && estado === 'realizado' && (!ex || ex.estado !== 'realizado')) {
      avisos.push('Exámenes médicos pendientes antes de cerrar la contratación. ¿Continuar?');
    }
    return avisos;
  }

  _modalObservacion(id) {
    var self = this;
    var a = this.aspirantes.filter(function (x) { return x.id === id; })[0];
    if (!a) return;
    var html = '<div class="selg-modal-backdrop" id="selg-backdrop">' +
      '<div class="ct-modal selg-modal" role="dialog" aria-modal="true">' +
        '<div class="ct-modal__head"><div><h2 class="ct-modal__title">Agregar observacion</h2>' +
        '<p class="ct-modal__sub">' + this._escHtml(a.nombre || '') + '</p></div>' +
        '<button class="ct-modal__close" type="button" aria-label="Cerrar">×</button></div>' +
        '<div class="ct-modal__body">' +
          '<label class="selg-field"><span>Observacion</span>' +
            '<textarea id="selg-ob-texto" rows="4" maxlength="280" placeholder="Texto libre (máximo 280 caracteres)"></textarea></label>' +
          '<label class="selg-field"><span>Etiquetas (opcional)</span>' +
            '<input type="text" id="selg-ob-etiquetas" maxlength="120" placeholder="EXA-01-12" /></label>' +
        '</div>' +
        '<div class="ct-modal__foot">' +
          '<button class="ct-btn ct-btn--ghost" type="button" data-action="close">Cancelar</button>' +
          '<button class="ct-btn ct-btn--primary" type="button" data-action="save">Guardar</button>' +
        '</div>' +
      '</div></div>';
    var wrap = document.createElement('div');
    wrap.innerHTML = html;
    var backdrop = wrap.firstChild;
    document.body.appendChild(backdrop);
    var cerrar = function () { if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop); };
    var pedirCierre = function () { self._cerrarConPregunta(backdrop, cerrar); };
    backdrop.querySelector('.ct-modal__close').onclick = pedirCierre;
    backdrop.querySelector('[data-action="close"]').onclick = pedirCierre;
    backdrop.onclick = function (e) { if (e.target === backdrop) pedirCierre(); };
    backdrop.querySelector('[data-action="save"]').onclick = async function () {
      var texto = backdrop.querySelector('#selg-ob-texto').value.trim();
      var etiquetas = backdrop.querySelector('#selg-ob-etiquetas').value
        .split(',').map(function (t) { return t.trim().toUpperCase(); })
        .filter(function (t) { return !!t; });
      if (!texto) { self._error('La observacion no puede estar vacia.'); return; }
      var r = await window.electronAPI.selAgregarObservacion({
        id: id, texto: texto, etiquetas: etiquetas
      });
      if (!r || !r.success) {
        self._error(r && r.error ? r.error.message : 'No se pudo guardar la observacion.');
        return;
      }
      cerrar();
      await self._cargar();
      self._ok('Observacion guardada');
    };
  }

  // ─── Alta de aspirante (cap. 6.3 y 7.6) ──────────────────────────────
  _modalNuevo() {
    var self = this;
    var html = '<div class="selg-modal-backdrop" id="selg-backdrop">' +
      '<div class="ct-modal selg-modal" role="dialog" aria-modal="true">' +
        '<div class="ct-modal__head"><div><h2 class="ct-modal__title">Nuevo aspirante</h2>' +
        '<p class="ct-modal__sub">Los datos de la hoja "PROCESO DE SELECCION"</p></div>' +
        '<button class="ct-modal__close" type="button" aria-label="Cerrar">×</button></div>' +
        '<div class="ct-modal__body">' +
          '<label class="selg-field"><span>Nombre completo</span>' +
            '<input type="text" id="selg-nu-nombre" maxlength="80" placeholder="Nombre y apellidos" /></label>' +
          '<label class="selg-field"><span>Cédula</span>' +
            '<input type="text" id="selg-nu-cedula" maxlength="10" inputmode="numeric" placeholder="6 a 10 dígitos" /></label>' +
          '<label class="selg-field"><span>Celular</span>' +
            '<input type="text" id="selg-nu-celular" maxlength="10" inputmode="numeric" placeholder="10 dígitos que empiezan por 3" /></label>' +
          '<label class="selg-field"><span>Correo (opcional)</span>' +
            '<input type="email" id="selg-nu-correo" placeholder="nombre@correo.com" /></label>' +
          '<label class="selg-field"><span>Cargo</span>' +
            '<input type="text" id="selg-nu-cargo" list="selg-cargos" maxlength="80" placeholder="Cargo de la vacante" /></label>' +
          '<datalist id="selg-cargos">' + this._cargos().map(function (c) {
            return '<option value="' + self._escHtml(c) + '"></option>';
          }).join('') + '</datalist>' +
          this._campoFecha('selg-nu-fecha', 'Fecha de inicio', 'Seleccione...', this._hoyIso()) +
          '<p class="selg-aviso" id="selg-nu-errores" hidden></p>' +
        '</div>' +
        '<div class="ct-modal__foot">' +
          '<button class="ct-btn ct-btn--ghost" type="button" data-action="close">Cancelar</button>' +
          '<button class="ct-btn ct-btn--primary" type="button" data-action="save" disabled>Guardar</button>' +
        '</div>' +
      '</div></div>';

    var wrap = document.createElement('div');
    wrap.innerHTML = html;
    var backdrop = wrap.firstChild;
    document.body.appendChild(backdrop);
    var cerrar = function () { if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop); };
    var pedirCierre = function () { self._cerrarConPregunta(backdrop, cerrar); };
    backdrop.querySelector('.ct-modal__close').onclick = pedirCierre;
    backdrop.querySelector('[data-action="close"]').onclick = pedirCierre;
    backdrop.onclick = function (e) { if (e.target === backdrop) pedirCierre(); };

    // 📦1157 · El modal recién montado trae sus desplegables propios.
    self._initSelgPickers(backdrop);
    var boton = backdrop.querySelector('[data-action="save"]');
    var cajaErrores = backdrop.querySelector('#selg-nu-errores');
    var campos = ['nombre', 'cedula', 'celular', 'correo', 'cargo', 'fechaInicio'];
    var inputs = {
      nombre: backdrop.querySelector('#selg-nu-nombre'),
      cedula: backdrop.querySelector('#selg-nu-cedula'),
      celular: backdrop.querySelector('#selg-nu-celular'),
      correo: backdrop.querySelector('#selg-nu-correo'),
      cargo: backdrop.querySelector('#selg-nu-cargo'),
      fechaInicio: backdrop.querySelector('#selg-nu-fecha')
    };

    var revalidar = function () {
      var d = {};
      campos.forEach(function (k) { d[k] = inputs[k].value; });
      var errores = this._validarLocal(d);
      boton.disabled = Object.keys(errores).length > 0;
      cajaErrores.hidden = Object.keys(errores).length === 0;
      cajaErrores.textContent = Object.keys(errores).map(function (k) { return errores[k]; }).join(' ');
    }.bind(this);
    Object.keys(inputs).forEach(function (k) {
      inputs[k].addEventListener('input', revalidar);
      inputs[k].addEventListener('change', revalidar);
    });

    boton.onclick = async function () {
      var d = {};
      campos.forEach(function (k) { d[k] = inputs[k].value; });
      var r = await window.electronAPI.selCreateAspirante({
        empresaId: self.companyName,
        nombre: d.nombre, cedula: d.cedula, celular: d.celular,
        correo: d.correo, cargo: d.cargo, fechaInicio: d.fechaInicio
      });
      if (!r || !r.success) {
        var err = (r && r.error && r.error.extra && r.error.extra.errores) || {};
        var msg = (r && r.error && r.error.message) || 'No se pudo guardar el aspirante.';
        cajaErrores.hidden = false;
        cajaErrores.textContent = Object.keys(err).length
          ? Object.keys(err).map(function (k) { return err[k]; }).join(' ')
          : msg;
        return;
      }
      cerrar();
      await self._cargar();
      self._ok('Aspirante creado');
    };
  }

  // Validaciones del cap. 7.6 (las mismas del main).
  _validarLocal(d) {
    var e = {};
    var nombre = (d.nombre || '').trim();
    if (nombre.length < 3 || nombre.length > 80) {
      e.nombre = 'Ingresa el nombre completo del aspirante.';
    }
    var cedula = (d.cedula || '').replace(/\D/g, '');
    if (cedula.length < 6 || cedula.length > 10) {
      e.cedula = 'Cédula inválida: 6 a 10 dígitos.';
    }
    var celular = (d.celular || '').replace(/\D/g, '');
    if (celular.length !== 10 || celular.charAt(0) !== '3') {
      e.celular = 'Celular inválido: 10 dígitos que inicien por 3.';
    }
    if (d.correo && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.correo.trim())) {
      e.correo = 'Correo electrónico inválido.';
    }
    if (!(d.cargo || '').trim()) {
      e.cargo = 'Selecciona o escribe el cargo de la vacante.';
    }
    if (!d.fechaInicio || d.fechaInicio > this._hoyIso()) {
      e.fechaInicio = 'La fecha de inicio no puede ser futura.';
    }
    return e;
  }

  _cargos() {
    var out = {};
    this.aspirantes.forEach(function (a) { if (a.cargo) out[a.cargo] = true; });
    return Object.keys(out).sort();
  }

  // ─── Importador (cap. 8) ─────────────────────────────────────────────
  _modalImportar() {
    var self = this;
    var html = '<div class="selg-modal-backdrop" id="selg-backdrop">' +
      '<div class="ct-modal selg-modal selg-modal--ancho" role="dialog" aria-modal="true">' +
        '<div class="ct-modal__head"><div><h2 class="ct-modal__title">Importar la hoja mensual</h2>' +
        '<p class="ct-modal__sub">Archivo CSV o Excel (.xlsx), o pega el rango copiado</p></div>' +
        '<button class="ct-modal__close" type="button" aria-label="Cerrar">×</button></div>' +
        '<div class="ct-modal__body">' +
          '<input type="file" id="selg-imp-archivo" class="selg-file" accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" />' +
          '<label class="selg-field"><span>O pega el contenido del archivo</span>' +
            '<textarea id="selg-imp-texto" rows="5" placeholder="FECHA INICIO;NOMBRE ASPIRANTE;CEDULA;..."></textarea></label>' +
          '<div class="selg-imp-prev" id="selg-imp-prev" hidden></div>' +
        '</div>' +
        '<div class="ct-modal__foot">' +
          '<button class="ct-btn ct-btn--ghost" type="button" data-action="close">Cancelar</button>' +
          '<button class="ct-btn ct-btn--ghost" type="button" data-action="preview">Previsualizar</button>' +
          '<button class="ct-btn ct-btn--primary" type="button" data-action="save" disabled>Importar</button>' +
        '</div>' +
      '</div></div>';

    var wrap = document.createElement('div');
    wrap.innerHTML = html;
    var backdrop = wrap.firstChild;
    document.body.appendChild(backdrop);
    var cerrar = function () { if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop); };
    var pedirCierre = function () { self._cerrarConPregunta(backdrop, cerrar); };
    backdrop.querySelector('.ct-modal__close').onclick = pedirCierre;
    backdrop.querySelector('[data-action="close"]').onclick = pedirCierre;
    backdrop.onclick = function (e) { if (e.target === backdrop) pedirCierre(); };

    var archivo = backdrop.querySelector('#selg-imp-archivo');
    var texto = backdrop.querySelector('#selg-imp-texto');
    var prev = backdrop.querySelector('#selg-imp-prev');
    var boton = backdrop.querySelector('[data-action="save"]');
    var botonPrev = backdrop.querySelector('[data-action="preview"]');

    archivo.onchange = function () {
      var f = archivo.files && archivo.files[0];
      if (!f) return;
      var nombre = String(f.name || '').toLowerCase();
      var esExcel = /\.xlsx?$/.test(nombre);
      if (!esExcel) {
        var lector = new FileReader();
        lector.onload = function () { texto.value = String(lector.result || ''); };
        lector.readAsText(f);
        return;
      }
      // 📦 1206 · Un Excel (.xlsx/.xls) viaja como BYTES: Electron 37 ya
      // no da la ruta del archivo, asi que el main lo convierte a CSV y el
      // importador de siempre hace el resto.
      if (!window.electronAPI || !window.electronAPI.selLeerExcelComoCsv) {
        self._error('Esta versión de la app todavía no lee Excel: actualiza la aplicación.');
        return;
      }
      var lectorX = new FileReader();
      lectorX.onload = async function () {
        var r = await window.electronAPI.selLeerExcelComoCsv({
          bytes: new Uint8Array(lectorX.result), nombre: f.name
        });
        if (!r || !r.success) {
          self._error((r && r.error && r.error.message) || 'No se pudo leer el archivo de Excel.');
          return;
        }
        texto.value = String((r.data && r.data.csv) || '');
      };
      lectorX.onerror = function () { self._error('No se pudo leer el archivo.'); };
      lectorX.readAsArrayBuffer(f);
    };

    botonPrev.onclick = async function () {
      var csv = texto.value;
      if (!csv.trim()) { self._error('Elige un archivo (CSV o Excel) o pega el contenido.'); return; }
      var r = await window.electronAPI.selImportarCSV({
        empresaId: self.companyName, csv: csv, previsualizar: true
      });
      if (!r || !r.success) {
        self._error(r && r.error ? r.error.message : 'No se pudo leer el archivo.');
        return;
      }
      var d = r.data || {};
      prev.hidden = false;
      prev.innerHTML = '<div class="selg-imp__resumen">' +
        (d.filas || []).length + ' filas detectadas · ' + (d.advertencias || []).length + ' advertencias</div>' +
        '<div class="selg-imp__tabla"><table class="selg-table"><thead><tr>' +
          '<th scope="col">Fila</th><th scope="col">Nombre</th><th scope="col">Cédula</th>' +
          '<th scope="col">Cargo</th><th scope="col">Inicio</th>' +
          '<th scope="col">Periodo</th><th scope="col">Apto</th>' +
          '<th scope="col">Avisos</th></tr></thead><tbody>' +
        (d.filas || []).map(function (f) {
          var avisos = (d.advertencias || []).filter(function (w) { return w.fila === f.fila; });
          return '<tr><td>' + f.fila + '</td><td>' + self._escHtml(f.nombre || '') + '</td>' +
            '<td>' + self._escHtml(f.cedula || '') + '</td><td>' + self._escHtml(f.cargo || '') + '</td>' +
            '<td>' + self._escHtml(f.fechaInicio || '') + '</td>' +
            '<td>' + self._escHtml(f.periodo ? self._mesEnPalabras(f.periodo) : '—') + '</td>' +
            '<td>' + self._escHtml(f.aptoEstado === 'contratado' ? 'CONTRATADO'
              : (f.aptoEstado === 'puntaje' ? String(f.aptoPuntaje) : '—')) + '</td>' +
            '<td>' + self._escHtml(avisos.map(function (w) { return w.mensaje; }).join(' ')) + '</td></tr>';
        }).join('') +
        '</tbody></table></div>';
      boton.disabled = !(d.filas || []).length;
    };

    boton.onclick = async function () {
      var r = await window.electronAPI.selImportarCSV({
        empresaId: self.companyName, csv: texto.value
      });
      if (!r || !r.success) {
        self._error(r && r.error ? r.error.message : 'No se pudo importar el archivo.');
        return;
      }
      cerrar();
      await self._cargar({ recalcularPeriodo: true });
      var dd = r.data || {};
      self._ok('Importación: ' + dd.creados + ' creados · ' + dd.actualizados +
        ' actualizados · ' + dd.omitidos + ' omitidos');
    };
  }

  // ─── Exportar (cap. 7.7 y 10.3) ─────────────────────────────────────
  _exportar() {
    var self = this;
    var acotado = !!(this.periodo && this.periodo !== 'todos');
    var ids = this._visibles().map(function (a) { return a.id; });
    var hacer = function () {
      var payload = {
        empresaId: self.companyName,
        periodo: self.periodo,
        filtros: {
          busqueda: self.filtros.busqueda,
          cargo: self.filtros.cargo,
          estado: self.filtros.estado,
          columna: self.filtros.columna,
          direccion: self.filtros.direccion
        },
        ids: ids
      };
      window.electronAPI.selExportarCSV(payload).then(function (r) {
        if (!r || !r.success) {
          self._error(r && r.error ? r.error.message : 'No se pudo exportar.');
          return;
        }
        self._ok('Exportado: ' + r.data.nombre + ' (' + r.data.filas + ' filas)');
      });
    };
    // Sin período acotado se pide confirmación (cap. 10.3).
    if (acotado) { hacer(); return; }
    this._confirmar('El filtro no está acotado a un período: se exportarán TODOS los aspirantes de la empresa. ¿Continuar?', hacer);
  }

  // ═══════════════════════════════════════════════════════════════════
  // TOOLBAR, ESTADOS Y EVENTOS
  // ═══════════════════════════════════════════════════════════════════

  _wireToolbar() {
    var self = this;

    var seg = this.container.querySelectorAll('[data-selg-lente]');
    seg.forEach(function (btn) {
      btn.onclick = function () { self._cambiarLente(btn.getAttribute('data-selg-lente')); };
    });

    var buscar = this.container.querySelector('#selg-buscar');
    if (buscar) {
      buscar.addEventListener('input', function () {
        if (self._timerBusqueda) clearTimeout(self._timerBusqueda);
        self._timerBusqueda = setTimeout(function () {
          self.filtros.busqueda = buscar.value;
          self.pagina = 1;
          self._renderTabla();
          self._renderTablero(); // 📦1225 · los dos paneles
          self._renderEstados();
          self._actualizarX();
        }, self.debounceMs);
      });
    }
    var x = this.container.querySelector('#selg-buscar-x');
    if (x) {
      x.onclick = function () {
        self.filtros.busqueda = '';
        if (buscar) buscar.value = '';
        self.pagina = 1;
        self._renderTabla();
        self._renderTablero(); // 📦1225 · los dos paneles
        self._renderEstados();
        self._actualizarX();
      };
    }

    var per = this.container.querySelector('#selg-periodo');
    if (per) {
      per.onchange = function () {
        self.periodo = per.value || null;
        self.pagina = 1;
        self._cargar();
      };
    }
    var cargo = this.container.querySelector('#selg-cargo');
    if (cargo) {
      cargo.onchange = function () {
        self.filtros.cargo = cargo.value;
        self.pagina = 1;
        self._renderTabla();
        self._renderTablero(); // 📦1225 · los dos paneles
        self._renderEstados();
      };
    }
    var estado = this.container.querySelector('#selg-estado');
    if (estado) {
      estado.onchange = function () {
        self.filtros.estado = estado.value;
        self.pagina = 1;
        self._renderTabla();
        self._renderTablero(); // 📦1225 · los dos paneles
        self._renderEstados();
      };
    }

    var bajas = this.container.querySelector('#selg-bajas');
    if (bajas) bajas.onclick = function () { self._cambiarVerBajas(!self.verBajas); };
    var nuevo = this.container.querySelector('#selg-nuevo');
    if (nuevo) nuevo.onclick = function () { self._modalNuevo(); };
    var importar = this.container.querySelector('#selg-importar');
    if (importar) importar.onclick = function () { self._modalImportar(); };
    var exportar = this.container.querySelector('#selg-exportar');
    if (exportar) exportar.onclick = function () { self._exportar(); };
    var perfil = this.container.querySelector('#selg-perfil');
    if (perfil) perfil.onclick = function () { self._modalPerfilAceptacion(); };

    var ths = this.container.querySelectorAll('[data-selg-sort]');
    ths.forEach(function (th) {
      th.setAttribute('tabindex', '0');
      th.onclick = function () { self._ordenarPor(th.getAttribute('data-selg-sort')); };
      th.onkeydown = function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          self._ordenarPor(th.getAttribute('data-selg-sort'));
        }
      };
    });

    // Clic en el chip de próximo contacto = date picker (cap. 7.4).
    this.container.addEventListener('click', function (e) {
      var chip = e.target.closest('[data-selg-estado]');
      if (!chip) return;
      e.stopPropagation();
      self._cambiarProximoContacto(chip.getAttribute('data-selg-estado'));
    });
  }

  _actualizarX() {
    var x = this.container.querySelector('#selg-buscar-x');
    if (x) x.hidden = !(this.filtros.busqueda && this.filtros.busqueda.length);
  }

  _ordenarPor(col) {
    if (this.filtros.columna === col) {
      this.filtros.direccion = this.filtros.direccion === 'desc' ? 'asc' : 'desc';
    } else {
      this.filtros.columna = col;
      this.filtros.direccion = 'asc';
    }
    this.pagina = 1;
    this._renderTabla();
  }

  async _cambiarProximoContacto(id) {
    var self = this;
    var a = this.aspirantes.filter(function (x) { return x.id === id; })[0];
    if (!a) return;
    var html = '<div class="selg-modal-backdrop" id="selg-backdrop">' +
      '<div class="ct-modal selg-modal selg-modal--sm" role="dialog" aria-modal="true">' +
        '<div class="ct-modal__head"><div><h2 class="ct-modal__title">Próximo contacto</h2>' +
        '<p class="ct-modal__sub">' + this._escHtml(a.nombre || '') + '</p></div>' +
        '<button class="ct-modal__close" type="button" aria-label="Cerrar">×</button></div>' +
        '<div class="ct-modal__body">' +
          this._campoFecha('selg-pc-fecha', 'Fecha', 'Seleccione...', a.proximoContacto || '') +
        '</div>' +
        '<div class="ct-modal__foot">' +
          '<button class="ct-btn ct-btn--ghost" type="button" data-action="close">Cancelar</button>' +
          '<button class="ct-btn ct-btn--primary" type="button" data-action="save">Guardar</button>' +
        '</div>' +
      '</div></div>';
    var wrap = document.createElement('div');
    wrap.innerHTML = html;
    var backdrop = wrap.firstChild;
    document.body.appendChild(backdrop);
    var cerrar = function () { if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop); };
    var pedirCierre = function () { self._cerrarConPregunta(backdrop, cerrar); };
    backdrop.querySelector('.ct-modal__close').onclick = pedirCierre;
    backdrop.querySelector('[data-action="close"]').onclick = pedirCierre;
    backdrop.onclick = function (e) { if (e.target === backdrop) pedirCierre(); };
    // 📦1157 · El modal recién montado trae sus desplegables propios.
    self._initSelgPickers(backdrop);
    backdrop.querySelector('[data-action="save"]').onclick = async function () {
      var fecha = backdrop.querySelector('#selg-pc-fecha').value;
      var r = await window.electronAPI.selSetProximoContacto({ id: id, fecha: fecha || null });
      if (!r || !r.success) {
        self._error(r && r.error ? r.error.message : 'No se pudo guardar la fecha.');
        return;
      }
      cerrar();
      await self._cargar();
      self._ok('Próximo contacto actualizado');
    };
  }

  // 📦1153 · El Aspirante puede estar en los activos o en las bajas.
  _buscarEnVista(id) {
    return this.aspirantes.concat(this.bajas || [])
      .filter(function (x) { return x.id === id; })[0] || null;
  }

  // El menú de 3 puntos de la fila (cap. 6.3).
  _menuFila(btn, id) {
    var self = this;
    this._cerrarMenu();
    var a = this._buscarEnVista(id);
    if (!a) return;
    var menu = document.createElement('div');
    menu.className = 'selg-menu';
    // 📦1153 · Un dado de baja no se edita ni avanza: solo se consulta o se
    // restaura. El backend rechaza esas mutaciones igual.
    menu.innerHTML = a.baja
      ? '<button type="button" data-menu="ver">Ver expediente</button>' +
        '<button type="button" data-menu="restaurar">Restaurar</button>'
      : '<button type="button" data-menu="ver">Ver expediente</button>' +
        '<button type="button" data-menu="editar">Editar</button>' +
        '<button type="button" data-menu="avance">Registrar avance</button>' +
        (this._puedeResultadoPruebas(a)
          ? '<button type="button" data-menu="prueba">Resultado de pruebas</button>'
          : '') +
        (a.noContinua
          ? '<button type="button" data-menu="reabrir">Reabrir proceso</button>'
          : '<button type="button" data-menu="nocontinua">No continúa</button>') +
        '<button type="button" data-menu="eliminar" class="is-danger">Dar de baja</button>';
    document.body.appendChild(menu);
    var r = btn.getBoundingClientRect();
    var top = Math.min(r.bottom + 6, window.innerHeight - 170);
    menu.style.top = top + 'px';
    menu.style.left = Math.max(8, Math.min(r.right - 170, window.innerWidth - 178)) + 'px';
    this._menu = menu;

    menu.querySelectorAll('[data-menu]').forEach(function (b) {
      b.onclick = function (e) {
        e.stopPropagation();
        var acc = b.getAttribute('data-menu');
        self._cerrarMenu();
        if (acc === 'ver') self._abrirExpediente(id, btn);
        else if (acc === 'avance') self._modalAvance(id);
        else if (acc === 'prueba') self._modalPruebaPsico(id);
        else if (acc === 'nocontinua') self._modalNoContinua(id);
        else if (acc === 'reabrir') self._reabrir(id);
        else if (acc === 'editar') self._modalEditar(a);
        else if (acc === 'eliminar') self._modalBaja(a);
        else if (acc === 'restaurar') self._restaurar(a);
      };
    });
    setTimeout(function () {
      document.addEventListener('click', function () { self._cerrarMenu(); }, { once: true });
    }, 0);
  }

  _cerrarMenu() {
    if (this._menu && this._menu.parentNode) this._menu.parentNode.removeChild(this._menu);
    this._menu = null;
  }

  _modalEditar(a) {
    var self = this;
    var html = '<div class="selg-modal-backdrop" id="selg-backdrop">' +
      '<div class="ct-modal selg-modal" role="dialog" aria-modal="true">' +
        '<div class="ct-modal__head"><div><h2 class="ct-modal__title">Editar aspirante</h2>' +
        '<p class="ct-modal__sub">' + this._escHtml(a.nombre || '') + '</p></div>' +
        '<button class="ct-modal__close" type="button" aria-label="Cerrar">×</button></div>' +
        '<div class="ct-modal__body">' +
          '<label class="selg-field"><span>Nombre completo</span><input type="text" id="selg-ed-nombre" maxlength="80" value="' + this._escHtml(a.nombre || '') + '" /></label>' +
          '<label class="selg-field"><span>Cédula</span><input type="text" id="selg-ed-cedula" maxlength="10" value="' + this._escHtml(a.cedula || '') + '" /></label>' +
          '<label class="selg-field"><span>Celular</span><input type="text" id="selg-ed-celular" maxlength="10" value="' + this._escHtml(a.celular || '') + '" /></label>' +
          '<label class="selg-field"><span>Correo</span><input type="email" id="selg-ed-correo" value="' + this._escHtml(a.correo || '') + '" /></label>' +
          '<label class="selg-field"><span>Cargo</span><input type="text" id="selg-ed-cargo" maxlength="80" value="' + this._escHtml(a.cargo || '') + '" /></label>' +
          this._campoFecha('selg-ed-fecha', 'Fecha de inicio', 'Seleccione...', a.fechaInicio || '') +
          '<p class="selg-aviso" id="selg-ed-errores" hidden></p>' +
        '</div>' +
        '<div class="ct-modal__foot">' +
          '<button class="ct-btn ct-btn--ghost" type="button" data-action="close">Cancelar</button>' +
          '<button class="ct-btn ct-btn--primary" type="button" data-action="save">Guardar</button>' +
        '</div>' +
      '</div></div>';
    var wrap = document.createElement('div');
    wrap.innerHTML = html;
    var backdrop = wrap.firstChild;
    document.body.appendChild(backdrop);
    var cerrar = function () { if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop); };
    var pedirCierre = function () { self._cerrarConPregunta(backdrop, cerrar); };
    backdrop.querySelector('.ct-modal__close').onclick = pedirCierre;
    backdrop.querySelector('[data-action="close"]').onclick = pedirCierre;
    backdrop.onclick = function (e) { if (e.target === backdrop) pedirCierre(); };
    // 📦1157 · El modal recién montado trae sus desplegables propios.
    self._initSelgPickers(backdrop);
    backdrop.querySelector('[data-action="save"]').onclick = async function () {
      var datos = {
        id: a.id,
        nombre: backdrop.querySelector('#selg-ed-nombre').value,
        cedula: backdrop.querySelector('#selg-ed-cedula').value,
        celular: backdrop.querySelector('#selg-ed-celular').value,
        correo: backdrop.querySelector('#selg-ed-correo').value,
        cargo: backdrop.querySelector('#selg-ed-cargo').value,
        fechaInicio: backdrop.querySelector('#selg-ed-fecha').value
      };
      var r = await window.electronAPI.selUpdateAspirante(
        Object.assign({ empresaId: self.companyName }, datos));
      if (!r || !r.success) {
        var err = (r && r.error && r.error.extra && r.error.extra.errores) || {};
        var caja = backdrop.querySelector('#selg-ed-errores');
        caja.hidden = false;
        caja.textContent = Object.keys(err).length
          ? Object.keys(err).map(function (k) { return err[k]; }).join(' ')
          : ((r && r.error && r.error.message) || 'No se pudo guardar.');
        return;
      }
      cerrar();
      await self._cargar();
      self._ok('Aspirante actualizado');
    };
  }

  // 📦1153 · El token de la sesión vive en renderer.js (authToken) y en
  // localStorage: el main lo valida para saber QUIÉN dio de baja o restauró.
  _tokenSesion() {
    try {
      if (typeof authToken !== 'undefined' && authToken) return authToken;
    } catch (e) { /* no hay sesion en este contexto */ }
    try {
      return window.localStorage.getItem('kair-auth-token') || null;
    } catch (e) { return null; }
  }

  // El nombre que se va a registrar como autor (solo para mostrarlo antes de
  // confirmar: el que queda en la base lo resuelve el main con la sesión).
  _autorVisible() {
    try {
      if (typeof currentUser !== 'undefined' && currentUser) {
        return currentUser.full_name || currentUser.email || null;
      }
    } catch (e) { /* noop */ }
    return null;
  }

  // 📦1153 · La BAJA LOGICA: motivo OBLIGATORIO (lista + detalle). El autor y la
  // fecha los pone el main. No se borra nada: el historial se conserva.
  _modalBaja(a) {
    var self = this;
    var motivos = (this.motivosBaja && this.motivosBaja.length) ? this.motivosBaja : ['Otro'];
    var autor = this._autorVisible();
    var html = '<div class="selg-modal-backdrop" id="selg-backdrop">' +
      '<div class="ct-modal selg-modal selg-modal--sm" role="dialog" aria-modal="true">' +
        '<div class="ct-modal__head"><div><h2 class="ct-modal__title">Dar de baja</h2>' +
        '<p class="ct-modal__sub">' + this._escHtml(a.nombre || '') + '</p></div>' +
        '<button class="ct-modal__close" type="button" aria-label="Cerrar">×</button></div>' +
        '<div class="ct-modal__body">' +
          '<p class="selg-aviso selg-aviso--info">El aspirante sale del listado, pero su historial se conserva. Podés restaurarlo desde "Dados de baja".</p>' +
          this._campoLista('selg-baja-motivo', 'Motivo de la baja', 'Selecciona un motivo',
            '<select id="selg-baja-motivo" class="selg-dd__native"><option value="">Selecciona un motivo</option>' +
            motivos.map(function (m) {
              return '<option value="' + self._escHtml(m) + '">' + self._escHtml(m) + '</option>';
            }).join('') + '</select>') +
          '<label class="selg-field"><span>Detalle (obligatorio si el motivo es Otro)</span>' +
            '<textarea id="selg-baja-detalle" maxlength="280" rows="3" placeholder="Qué pasó, en una línea"></textarea></label>' +
          '<p class="selg-baja__autor">' + (autor
            ? 'Se registrará como autor: ' + this._escHtml(autor)
            : 'No hay sesión activa: la baja quedará sin autor registrado.') + '</p>' +
          '<p class="selg-aviso" id="selg-baja-errores" hidden></p>' +
        '</div>' +
        '<div class="ct-modal__foot">' +
          '<button class="ct-btn ct-btn--ghost" type="button" data-action="close">Cancelar</button>' +
          '<button class="ct-btn ct-btn--primary" type="button" data-action="save" disabled>Dar de baja</button>' +
        '</div>' +
      '</div></div>';

    var wrap = document.createElement('div');
    wrap.innerHTML = html;
    var backdrop = wrap.firstChild;
    document.body.appendChild(backdrop);
    var cerrar = function () { if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop); };
    var pedirCierre = function () { self._cerrarConPregunta(backdrop, cerrar); };
    backdrop.querySelector('.ct-modal__close').onclick = pedirCierre;
    backdrop.querySelector('[data-action="close"]').onclick = pedirCierre;
    backdrop.onclick = function (e) { if (e.target === backdrop) pedirCierre(); };

    // 📦1157 · El modal recién montado trae sus desplegables propios.
    self._initSelgPickers(backdrop);
    var selMotivo = backdrop.querySelector('#selg-baja-motivo');
    var txtDetalle = backdrop.querySelector('#selg-baja-detalle');
    var boton = backdrop.querySelector('[data-action="save"]');
    var caja = backdrop.querySelector('#selg-baja-errores');
    var revalidar = function () {
      var motivo = selMotivo.value;
      var detalle = txtDetalle.value.trim();
      boton.disabled = !motivo || (motivo === 'Otro' && !detalle);
      caja.hidden = true;
    };
    selMotivo.addEventListener('change', revalidar);
    txtDetalle.addEventListener('input', revalidar);

    boton.onclick = async function () {
      var r = await window.electronAPI.selDeleteAspirante({
        id: a.id,
        motivo: selMotivo.value,
        detalle: txtDetalle.value.trim(),
        token: self._tokenSesion()
      });
      if (!r || !r.success) {
        var err = (r && r.error && r.error.extra && r.error.extra.errores) || {};
        caja.hidden = false;
        caja.textContent = Object.keys(err).length
          ? Object.keys(err).map(function (k) { return err[k]; }).join(' ')
          : ((r && r.error && r.error.message) || 'No se pudo dar de baja.');
        return;
      }
      cerrar();
      if (self.seleccionado === a.id) self._cerrarExpediente();
      await self._cargar();
      self._ok('Aspirante dado de baja');
    };
  }

  // 📦1153 · La restauración devuelve el Aspirante al listado activo.
  _restaurar(a) {
    var self = this;
    this._confirmar('¿Restaurar a ' + (a.nombre || 'este aspirante') +
      '? Volverá al listado de aspirantes activos con todo su historial.', async function () {
      var r = await window.electronAPI.selRestaurarAspirante({ id: a.id, token: self._tokenSesion() });
      if (!r || !r.success) {
        self._error(r && r.error ? r.error.message : 'No se pudo restaurar.');
        return;
      }
      if (self.seleccionado === a.id) self._cerrarExpediente();
      await self._cargar();
      self._ok('Aspirante restaurado');
    });
  }

  // ═══════════════════════════════════════════════════════════════════
  // ESTADOS DE LA INTERFAZ (cap. 6.6)
  // ═══════════════════════════════════════════════════════════════════

  _pintarSkeleton() {
    var t = this.container.querySelector('#selg-tbody');
    if (!t) return;
    var filas = '';
    for (var i = 0; i < 5; i++) {
      filas += '<tr class="selg-skel"><td><span class="selg-skel__b"></span></td><td><span class="selg-skel__b"></span></td>' +
        '<td><span class="selg-skel__b"></span></td><td><span class="selg-skel__b"></span></td>' +
        '<td><span class="selg-skel__b"></span></td><td><span class="selg-skel__b"></span></td>' +
        '<td><span class="selg-skel__b"></span></td><td><span class="selg-skel__b"></span></td>' +
        '<td><span class="selg-skel__b"></span></td><td></td></tr>';
    }
    t.innerHTML = filas;
    var bar = this.container.querySelector('#selg-kpis');
    if (bar) bar.classList.add('is-loading');
  }

  _ocultarSkeleton() {
    var bar = this.container.querySelector('#selg-kpis');
    if (bar) bar.classList.remove('is-loading');
    // 📦1212 · Si la carga falla, la tabla no puede quedar con las 5 filas
    // grises de esqueleto para siempre: se limpian y se ve el aviso de error.
    var t = this.container.querySelector('#selg-tbody');
    if (t) {
      var skel = t.querySelectorAll('tr.selg-skel');
      for (var i = 0; i < skel.length; i++) {
        if (skel[i].parentNode) skel[i].parentNode.removeChild(skel[i]);
      }
    }
  }

  _renderEstados() {
    var vacio = this.container.querySelector('#selg-vacio');
    var sinRes = this.container.querySelector('#selg-sinresultados');
    var panel = this.container.querySelector('#selg-panel-tabla');
    var board = this.container.querySelector('#selg-panel-tablero');
    var total = this.aspirantes.length;
    var visibles = this._visibles().length;

    // 📦1153 · En "Dados de baja" la tabla muestra las bajas y no hay tablero.
    if (this.verBajas) {
      var selfB = this;
      var nb = visibles;
      var hayBajas = (this.bajas || []).length > 0;
      if (vacio) vacio.hidden = true;
      if (sinRes) {
        sinRes.hidden = nb !== 0;
        if (nb === 0) {
          sinRes.innerHTML = '<div class="selg-estado__caja">' +
            '<h3 class="selg-estado__t">' +
              (hayBajas ? 'Sin bajas para el filtro actual' : 'No hay aspirantes dados de baja') +
            '</h3>' +
            '<p class="selg-estado__p">' +
              (hayBajas
                ? 'Prueba con otro cargo o término de búsqueda.'
                : 'Cuando des de baja a un aspirante queda aquí, con su motivo, su fecha y su autor.') +
            '</p>' +
            '<div class="selg-estado__cta">' +
              '<button type="button" class="selg-btn selg-btn--ghost" data-selg-cta="activos">Volver a los activos</button>' +
            '</div>' +
          '</div>';
        }
      }
      if (panel) panel.hidden = nb === 0;
      if (board) board.hidden = true;
      this.container.querySelectorAll('[data-selg-cta="activos"]').forEach(function (b) {
        b.onclick = function () { selfB._cambiarVerBajas(false); };
      });
      return;
    }

    var hayFiltros = !!(this.filtros.busqueda || this.filtros.cargo || this.filtros.estado ||
      this.filtros.pruebas || this.filtros.examenes ||
      (this.periodo && this.periodo !== 'todos'));

    if (vacio) {
      vacio.hidden = total !== 0;
      if (total === 0) {
        vacio.innerHTML = '<div class="selg-estado__caja">' +
          '<span class="selg-estado__i">' + this._iconoBandeja() + '</span>' +
          '<h3 class="selg-estado__t">Aun no hay aspirantes en esta empresa</h3>' +
          '<p class="selg-estado__p">Crea el primero o importa la pestaña mensual de la hoja "PROCESO DE SELECCION".</p>' +
          '<div class="selg-estado__cta">' +
            '<button type="button" class="selg-btn selg-btn--primary" data-selg-cta="nuevo">+ Nuevo aspirante</button>' +
            '<button type="button" class="selg-btn selg-btn--ghost" data-selg-cta="importar">Importar la hoja mensual</button>' +
          '</div>' +
        '</div>';
      }
    }
    if (sinRes) {
      sinRes.hidden = !(total > 0 && visibles === 0);
      if (!sinRes.hidden) {
        sinRes.innerHTML = '<div class="selg-estado__caja">' +
          '<h3 class="selg-estado__t">Sin aspirantes para el filtro actual</h3>' +
          '<p class="selg-estado__p">Prueba con otro período, cargo o término de búsqueda.</p>' +
          '<div class="selg-estado__cta">' +
            '<button type="button" class="selg-btn selg-btn--ghost" data-selg-cta="limpiar">Limpiar filtros</button>' +
          '</div>' +
        '</div>';
      }
    }
    // Los dos paneles respetan la lente (cap. 6.3): si no, el de la tabla
    // tapa al del tablero y el tablero nunca se ve.
    if (panel) panel.hidden = total === 0 || this.lente !== 'tabla';
    if (board) board.hidden = total === 0 || this.lente !== 'tablero';

    var self = this;
    this.container.querySelectorAll('[data-selg-cta]').forEach(function (b) {
      b.onclick = function () {
        var acc = b.getAttribute('data-selg-cta');
        if (acc === 'nuevo') self._modalNuevo();
        else if (acc === 'importar') self._modalImportar();
        else if (acc === 'limpiar') self._limpiarFiltros();
        else if (acc === 'activos') self._cambiarVerBajas(false);
      };
    });
  }

  _limpiarFiltros() {
    this.filtros.busqueda = '';
    this.filtros.cargo = '';
    this.filtros.estado = '';
    this.filtros.pruebas = false;
    this.filtros.examenes = false;
    this.pagina = 1;
    var buscar = this.container.querySelector('#selg-buscar');
    if (buscar) buscar.value = '';
    var cargo = this.container.querySelector('#selg-cargo');
    if (cargo) cargo.value = '';
    var estado = this.container.querySelector('#selg-estado');
    if (estado) estado.value = '';
    this._renderOpcionesFiltros();
    this._renderTabla();
    this._renderTablero(); // 📦1225 · los dos paneles
    this._renderEstados();
    this._actualizarX();
  }

  _mostrarError(msg) {
    var err = this.container.querySelector('#selg-error');
    if (!err) return;
    if (!msg) { err.hidden = true; err.innerHTML = ''; return; }
    err.hidden = false;
    err.innerHTML = '<div class="selg-estado__caja selg-estado__caja--error">' +
      '<h3 class="selg-estado__t">No se pudo cargar el seguimiento</h3>' +
      '<p class="selg-estado__p">' + this._escHtml(msg) + '</p>' +
      '<div class="selg-estado__cta">' +
        '<button type="button" class="selg-btn selg-btn--primary" data-selg-retry="1">Reintentar</button>' +
      '</div></div>';
    var self = this;
    var btn = err.querySelector('[data-selg-retry]');
    if (btn) btn.onclick = function () { self._cargar(); };
  }

  // ═══════════════════════════════════════════════════════════════════
  // LENTES, TECLADO Y UTILIDADES
  // ═══════════════════════════════════════════════════════════════════

  // 📦1153 · El interruptor de "Dados de baja": muestra las bajas con su motivo,
  // su fecha y su autor, y desactiva el tablero y el export (son de los activos).
  _cambiarVerBajas(on) {
    this.verBajas = !!on;
    this.pagina = 1;
    if (this.verBajas && this.lente === 'tablero') this._cambiarLente('tabla');
    this._actualizarBotonBajas();
    this._renderTabla();
    this._renderEstados();
  }

  _actualizarBotonBajas() {
    var btn = this.container.querySelector('#selg-bajas');
    if (btn) {
      var n = (this.bajas || []).length;
      btn.textContent = 'Dados de baja (' + n + ')';
      btn.classList.toggle('is-on', !!this.verBajas);
      btn.setAttribute('aria-pressed', this.verBajas ? 'true' : 'false');
    }
    var exp = this.container.querySelector('#selg-exportar');
    if (exp) {
      exp.disabled = !!this.verBajas;
      exp.title = this.verBajas ? 'El export es de los aspirantes activos' : '';
    }
    this.container.querySelectorAll('[data-selg-lente]').forEach(function (b) {
      if (b.getAttribute('data-selg-lente') === 'tablero') b.disabled = !!this.verBajas;
    }, this);
  }

  _lenteRecordada() {
    try {
      var l = window.localStorage.getItem('kair.seleccion.lente');
      if (l === 'tabla' || l === 'tablero') this.lente = l;
    } catch (e) { /* localStorage bloqueado */ }
  }

  _cambiarLente(lente) {
    this.lente = lente === 'tablero' ? 'tablero' : 'tabla';
    try { window.localStorage.setItem('kair.seleccion.lente', this.lente); } catch (e) { /* noop */ }
    var self = this;
    this.container.querySelectorAll('[data-selg-lente]').forEach(function (btn) {
      var on = btn.getAttribute('data-selg-lente') === self.lente;
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    this.container.querySelectorAll('[data-selg-panel]').forEach(function (p) {
      if (p.getAttribute('data-selg-panel') === self.lente) p.removeAttribute('hidden');
      else p.setAttribute('hidden', '');
    });
    this._renderEstados();
  }

  _wireTeclado() {
    var self = this;
    this._onKey = function (e) {
      if (e.key !== 'Escape') return;
      // 📦1157 · Con un desplegable abierto, Esc cierra el menú y NO sigue: si
      // no, además de cerrar el menú abriría la pregunta de cerrar el modal.
      if (self._cerrarTodosSelg()) return;
      // 📦1154 · Con una pregunta abierta, Esc es "seguir editando".
      var pregunta = document.getElementById('selg-confirm-backdrop');
      if (pregunta) {
        var no = pregunta.querySelector('[data-action="no"]');
        if (no) no.click();
        else if (pregunta.parentNode) pregunta.parentNode.removeChild(pregunta);
        return;
      }
      // 📦1154 · Con un modal abierto, Esc pregunta antes de descartar.
      var backdrop = document.querySelector('.selg-modal-backdrop');
      if (backdrop) {
        self._cerrarConPregunta(backdrop, function () {
          if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
        });
        return;
      }
      if (self.seleccionado) { self._cerrarExpediente(); return; }
    };
    document.addEventListener('keydown', this._onKey);
  }

  /* ================= DESPLEGABLES PROPIOS (📦1157 · selg-dd) =================
     El <select> y el <input type="date"> nativos quedan OCULTOS y siguen
     siendo la fuente de verdad: los filtros, la validación y el guardado leen
     los mismos IDs. El desplegable es una VISTA encima, no un reemplazo.
     Mismo patrón que ausentismo, capacitaciones e inducciones. */

  // ── El marcado ─────────────────────────────────────────────────────────

  /** Un campo de LISTA de un modal: rótulo + desplegable propio + el <select>
   *  nativo oculto con sus mismas opciones. */
  _campoLista(id, rotulo, inicial, nativoHtml, ayuda, destinoAyuda, panelId) {
    return this._campoDesplegable(id, rotulo, inicial, nativoHtml, false, ayuda, destinoAyuda, panelId);
  }

  /** Un campo de FECHA de un modal: rótulo + calendario propio + el
   *  <input type="date"> nativo oculto. */
  _campoFecha(id, rotulo, inicial, valor) {
    return this._campoDesplegable(id, rotulo, inicial,
      '<input type="date" id="' + id + '" class="selg-dd__native" value="' +
        this._escHtml(valor || '') + '" />', true);
  }

  /** 📦1216 · Un campo de HORA opcional: rótulo + rejilla propia de cuartos
   *  de hora + el <input type="time"> nativo oculto (fuente de verdad). */
  _campoHora(id, rotulo, inicial, valor) {
    return '<div class="selg-field">' +
      '<label class="selg-field__rot" for="' + id + '">' + rotulo + '</label>' +
      '<div class="selg-dd selg-dd--hora" data-selg-dd="' + id + '">' +
        '<button type="button" class="selg-dd__toggle" aria-haspopup="listbox" aria-expanded="false">' +
          SELG_ICO_RELOJ +
          '<span class="selg-dd__value">' + inicial + '</span>' +
          SELG_CHEVRON +
        '</button>' +
        '<div class="selg-dd__menu" hidden></div>' +
      '</div>' +
      '<input type="time" id="' + id + '" class="selg-dd__native" value="' +
        this._escHtml(valor || '') + '" />' +
    '</div>';
  }

  _campoDesplegable(id, rotulo, inicial, nativoHtml, esFecha, ayuda, destinoAyuda, panelId) {
    // 📦1175 · La ayuda del criterio: un "?" al lado del rotulo que
    // despliega la explicacion en un panel ANCHO. El boton lleva el
    // texto (lo escribe el handler al pulsarlo) y el panel se pinta
    // aparte: las ocho dimensiones comparten UN panel, asi que no
    // puede vivir dentro de la celda (una columna de 130 px).
    var destino = destinoAyuda || id;
    var botonAyuda = ayuda
      ? ('<button type="button" class="selg-pf__ayuda-btn" data-selg-pf-ayuda-btn="' + destino + '" ' +
          'data-selg-pf-ayuda-txt="' + this._escHtml(ayuda) + '" ' +
          'aria-expanded="false" aria-label="Qué mide este criterio y qué espera">?</button>')
      : '';
    var panelAyuda = panelId
      ? ('<p class="selg-pf__ayuda" data-selg-pf-ayuda="' + panelId + '" aria-hidden="true"></p>')
      : '';
    return '<div class="selg-field">' +
      '<label class="selg-field__rot" for="' + id + '">' + botonAyuda + rotulo + '</label>' +
      '<div class="selg-dd ' + (esFecha ? 'selg-dd--fecha' : 'selg-dd--lista') + '" data-selg-dd="' + id + '">' +
        '<button type="button" class="selg-dd__toggle" aria-haspopup="' + (esFecha ? 'dialog' : 'listbox') + '" aria-expanded="false">' +
          (esFecha ? SELG_ICO_CAL : '') +
          '<span class="selg-dd__value">' + inicial + '</span>' + SELG_CHEVRON +
        '</button>' +
        '<div class="selg-dd__menu" hidden></div>' +
      '</div>' +
      nativoHtml +
      panelAyuda +
    '</div>';
  }

  // ── La grilla del mes ───────────────────────────────────────────────────

  /** La grilla del mes en 42 celdas (6 semanas), con la semana en lunes: la
   *  que ya usan el resto de los desplegables de la app. Pura: sin this y sin
   *  DOM. */
  _buildMonthGridSelg(year, month) {
    var DIAS_MES = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    var bisiesto = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    var diasDelMes = (month === 1 && bisiesto) ? 29 : DIAS_MES[month];
    var aIso = function (f) {
      var mm = String(f.getMonth() + 1).padStart(2, '0');
      var dd = String(f.getDate()).padStart(2, '0');
      return f.getFullYear() + '-' + mm + '-' + dd;
    };
    var offset = (new Date(year, month, 1).getDay() + 6) % 7;
    var celdas = [];
    var i;
    for (i = offset; i >= 1; i--) {
      var f = new Date(year, month, 1 - i);
      celdas.push({ iso: aIso(f), day: f.getDate(), inMonth: false });
    }
    for (var d = 1; d <= diasDelMes; d++) {
      celdas.push({ iso: aIso(new Date(year, month, d)), day: d, inMonth: true });
    }
    var siguiente = 1;
    while (celdas.length < 42) {
      celdas.push({ iso: aIso(new Date(year, month + 1, siguiente)), day: siguiente, inMonth: false });
      siguiente++;
    }
    return celdas;
  }

  // ── El enganche ─────────────────────────────────────────────────────────

  /** Engancha los desplegables propios que haya dentro de `raiz` (la vista o
   *  un modal recién montado) y deja puestos los listeners de documento.
   *  Los listeners se REEMPLAZAN en cada llamada: la vista se vuelve a montar
   *  en cada visita y los modales se crean uno por uno. */
  _initSelgPickers(raiz) {
    var self = this;
    var cont = raiz || document;
    var dds = cont.querySelectorAll('.selg-dd');
    if (!dds.length) return;

    if (this._selgDocClick) {
      document.removeEventListener('click', this._selgDocClick);
      document.removeEventListener('scroll', this._selgDocScroll, true);
    }
    this._selgDocClick = function (ev) {
      // Un clic DENTRO de un desplegable nunca lo cierra. Se revisa el camino
      // completo del evento (composedPath) y no solo el destino: al repintar
      // el menú (innerHTML) el botón pulsado queda DESCONECTADO del documento.
      var dentro = (ev.composedPath ? ev.composedPath() : []).some(function (n) {
        return n && n.classList && n.classList.contains('selg-dd');
      }) || (ev.target && ev.target.closest && !!ev.target.closest('.selg-dd'));
      if (!dentro) self._cerrarTodosSelg();
    };
    document.addEventListener('click', this._selgDocClick);
    // El scroll cierra los menús: uno que se suelta del scroller (fixed) se
    // quedaría pegado a un punto que ya no existe. 📦1216 · El propio menú
    // scrollea (la rejilla de horas): su scroll NO lo cierra, o la barra se
    // cerraría en la mano al arrastrarla (y al centrar la hora elegida).
    this._selgDocScroll = function (ev) {
      var dentro = (ev && ev.composedPath ? ev.composedPath() : []).some(function (n) {
        return n && n.classList && n.classList.contains('selg-dd');
      }) || (ev && ev.target && ev.target.closest && !!ev.target.closest('.selg-dd'));
      if (!dentro) self._cerrarTodosSelg();
    };
    document.addEventListener('scroll', this._selgDocScroll, true);
    // Esc NO se escucha acá: lo maneja _wireTeclado (un solo dueño), que
    // cierra primero el desplegable abierto y no sigue.

    dds.forEach(function (dd) { self._engancharSelg(dd); });
  }

  /** Engancha UN desplegable: el menú (delegado, sobrevive a los repintados),
   *  el botón y el rótulo del campo. */
  _engancharSelg(dd) {
    var self = this;
    var native = document.getElementById(dd.getAttribute('data-selg-dd'));
    var toggle = dd.querySelector('.selg-dd__toggle');
    var menu = dd.querySelector('.selg-dd__menu');
    if (!native || !toggle || !menu) return;
    var esFecha = native.type === 'date';
    var esHora = native.type === 'time';
    var esLista = native.tagName === 'SELECT';

    if (esFecha) {
      // Calendario: un solo listener delegado en el menú (sobrevive a los
      // repintados de _pintarCalendarioSelg, que usa innerHTML).
      menu.addEventListener('click', function (ev) {
        // Un clic dentro del calendario JAMÁS debe cerrar el menú.
        ev.stopPropagation();
        var acc = ev.target.closest ? ev.target.closest('[data-selg-accion]') : null;
        if (!acc) return;
        var tipo = acc.getAttribute('data-selg-accion');
        if (tipo === 'mes') {
          var delta = parseInt(acc.getAttribute('data-selg-delta'), 10) || 0;
          var vista = (dd.getAttribute('data-selg-view') || '').split('-');
          var base = new Date(parseInt(vista[0], 10), parseInt(vista[1], 10) + delta, 1);
          dd.setAttribute('data-selg-view', base.getFullYear() + '-' + base.getMonth());
          self._pintarCalendarioSelg(dd);
        } else if (tipo === 'dia') {
          var iso = acc.getAttribute('data-iso') || '';
          native.value = iso;
          // La vista queda en el mes del día elegido: al reabrir el
          // calendario se ve el mes donde está la fecha.
          var p = iso.split('-');
          if (p.length === 3) dd.setAttribute('data-selg-view', p[0] + '-' + (parseInt(p[1], 10) - 1));
          native.dispatchEvent(new Event('change', { bubbles: true }));
          self._actualizarLabelSelg(dd);
          self._cerrarSelg(dd);
        } else if (tipo === 'hoy') {
          var h = new Date();
          native.value = h.getFullYear() + '-' +
            String(h.getMonth() + 1).padStart(2, '0') + '-' +
            String(h.getDate()).padStart(2, '0');
          dd.setAttribute('data-selg-view', h.getFullYear() + '-' + h.getMonth());
          native.dispatchEvent(new Event('change', { bubbles: true }));
          self._actualizarLabelSelg(dd);
          self._cerrarSelg(dd);
        } else if (tipo === 'limpiar') {
          native.value = '';
          dd.removeAttribute('data-selg-view');
          native.dispatchEvent(new Event('change', { bubbles: true }));
          self._actualizarLabelSelg(dd);
          self._cerrarSelg(dd);
        }
      });
    } else if (esHora) {
      // 📦1216 · Cuartos de hora: un solo listener delegado en el menú
      // (sobrevive a los repintados de _pintarHorasSelg, que usa innerHTML).
      menu.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var acc = ev.target.closest ? ev.target.closest('[data-selg-accion]') : null;
        if (!acc) return;
        var tipo = acc.getAttribute('data-selg-accion');
        if (tipo === 'hora') {
          native.value = acc.getAttribute('data-value') || '';
        } else if (tipo === 'limpiar') {
          native.value = '';
        } else {
          return;
        }
        native.dispatchEvent(new Event('change', { bubbles: true }));
        self._actualizarLabelSelg(dd);
        self._cerrarSelg(dd);
      });
    } else if (esLista) {
      // Una lista de opciones. Se leen del propio <select>, que queda oculto y
      // es la fuente de verdad: así el desplegable no puede quedar
      // desactualizado con el campo.
      menu.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var acc = ev.target.closest ? ev.target.closest('[data-selg-accion="opcion"]') : null;
        if (!acc) return;
        native.value = acc.getAttribute('data-value') || '';
        native.dispatchEvent(new Event('change', { bubbles: true }));
        self._actualizarLabelSelg(dd);
        self._cerrarSelg(dd);
      });
    }

    toggle.addEventListener('click', function () {
      if (toggle.disabled) return;
      var abierto = !menu.hidden;
      self._cerrarTodosSelg();
      if (!abierto) self._abrirSelg(dd);
    });

    // El rótulo del campo también abre el desplegable
    var campo = dd.closest('.selg-field');
    var rotulo = campo ? campo.querySelector('label[for="' + native.id + '"]') : null;
    if (rotulo) {
      rotulo.addEventListener('click', function (ev) {
        if (toggle.disabled) return;
        // El label[for] activaría el nativo oculto
        ev.preventDefault();
        // Sin esto el clic burbujea a documento y el listener de "clic fuera"
        // cierra el menú que acaba de abrirse
        ev.stopPropagation();
        var abierto = !menu.hidden;
        self._cerrarTodosSelg();
        if (!abierto) self._abrirSelg(dd);
      });
    }

    self._actualizarLabelSelg(dd);
  }

  // ── Abrir, cerrar y posicionar ──────────────────────────────────────────

  /** El scroller que puede recortar el menú: el cuerpo del modal o el primer
   *  ancestro con overflow-y de scroll. Desde el 📦1208 `.selg-wrap` ES un
   *  scroller (el wrapper de scroll del módulo), así que el menú del toolbar
   *  se mide contra él: si no cabe hacia abajo, se abre hacia arriba. */
  _scrollerSelg(dd) {
    var enModal = dd.closest('.ct-modal__body');
    if (enModal) return enModal;
    var n = dd.parentElement;
    while (n && n !== document.body) {
      var oy = '';
      try { oy = window.getComputedStyle(n).overflowY; } catch (e) { oy = ''; }
      if (oy === 'auto' || oy === 'scroll' || oy === 'overlay') return n;
      n = n.parentElement;
    }
    return null;
  }

  _abrirSelg(dd) {
    var menu = dd.querySelector('.selg-dd__menu');
    var toggle = dd.querySelector('.selg-dd__toggle');
    if (!menu || !toggle || !menu.hidden) return;
    if (dd.classList.contains('selg-dd--fecha')) this._pintarCalendarioSelg(dd);
    else if (dd.classList.contains('selg-dd--hora')) this._pintarHorasSelg(dd);
    else this._pintarOpcionesSelg(dd);
    this._actualizarLabelSelg(dd);
    // El menú se reposiciona desde cero en cada apertura: si la vez anterior
    // quedó suelto (fixed), vuelve al flujo normal.
    this._resetMenuPosSelg(menu);
    menu.hidden = false;
    dd.classList.add('selg-dd--open');
    toggle.setAttribute('aria-expanded', 'true');
    // 📦1216 · Ya con medidas: la rejilla de horas se centra en la hora
    // elegida (o en la primera, si el campo está vacío).
    if (dd.classList.contains('selg-dd--hora')) this._centrarHorasSelg(dd);

    // El toolbar y el modal tienen scroll: si el menú no cabe hacia abajo se
    // abre hacia arriba; y si se pasa del borde derecho se ancla a la derecha.
    var tRect = toggle.getBoundingClientRect();
    var mAlto = menu.offsetHeight;
    var mAncho = menu.offsetWidth;
    var scroller = this._scrollerSelg(dd);
    var sRect = scroller ? scroller.getBoundingClientRect() : null;
    var limiteAbajo = Math.min(sRect ? sRect.bottom : window.innerHeight, window.innerHeight);
    var limiteArriba = Math.max(sRect ? sRect.top : 0, 0);
    var cabeAbajo = (limiteAbajo - tRect.bottom) >= (mAlto + 8);
    var cabeArriba = (tRect.top - limiteArriba) >= (mAlto + 8);
    if (cabeAbajo) {
      menu.classList.remove('selg-dd__menu--up');
    } else if (cabeArriba) {
      menu.classList.add('selg-dd__menu--up');
    } else {
      // No cabe ni ABAJO ni ARRIBA dentro de su scroller (el cuerpo del modal
      // tiene overflow-y:auto y el calendario mide 306 px). Un menú absolute
      // se recorta y se pierden los botones de abajo. Se suelta del scroller
      // (position:fixed) y se mide contra la VENTANA, que es donde está el
      // espacio de verdad.
      menu.classList.remove('selg-dd__menu--up');
      menu.style.position = 'fixed';
      // 📦1204 · Suelto del scroller, el "100%" del min-width ya no es
      // el del campo: es el de la VENTANA (y el min-width le gana al
      // max-width), así que el menú se ponía del ancho de la pantalla y se
      // salía de ella. Se le fija aquí el ancho que ya tenía (medido con
      // el menú en su sitio), para que se vea igual que cuando no se suelta.
      menu.style.minWidth = '0px';
      menu.style.width = mAncho + 'px';
      menu.style.maxWidth = 'none';
      var vh = window.innerHeight;
      var top;
      if (vh - tRect.bottom - 8 >= mAlto) top = tRect.bottom + 6;
      else if (tRect.top - 8 >= mAlto) top = tRect.top - mAlto - 6;
      else top = Math.max(8, Math.round((vh - mAlto) / 2));
      menu.style.top = top + 'px';
      var izq = tRect.left;
      if (izq + mAncho > window.innerWidth - 8) izq = window.innerWidth - mAncho - 8;
      if (izq < 8) izq = 8;
      menu.style.left = izq + 'px';
    }

    if (menu.style.position !== 'fixed') {
      menu.style.left = '';
      menu.style.right = '';
      var limiteDerecha = Math.min(sRect ? sRect.right : window.innerWidth, window.innerWidth);
      if (tRect.left + mAncho > limiteDerecha - 8) {
        menu.style.left = 'auto';
        menu.style.right = '0';
      }
    }
  }

  /** Devuelve el menú a su posición normal (dentro de su scroller) y limpia
   *  los estilos inline de posición y de ancho. */
  _resetMenuPosSelg(menu) {
    if (!menu) return;
    menu.style.position = '';
    menu.style.top = '';
    menu.style.bottom = '';
    menu.style.left = '';
    menu.style.right = '';
    // 📦1204 · También el ancho: si no, el menú se llevía el del
    // menú suelto de la apertura anterior.
    menu.style.width = '';
    menu.style.minWidth = '';
    menu.style.maxWidth = '';
    menu.classList.remove('selg-dd__menu--up');
  }

  _cerrarSelg(dd) {
    var menu = dd.querySelector('.selg-dd__menu');
    var toggle = dd.querySelector('.selg-dd__toggle');
    if (menu) { menu.hidden = true; this._resetMenuPosSelg(menu); }
    dd.classList.remove('selg-dd--open');
    if (toggle) toggle.setAttribute('aria-expanded', 'false');
  }

  /** Cierra TODOS: los del modal y los de los filtros. Devuelve cuántos
   *  menús estaban abiertos (0 si no había ninguno). */
  _cerrarTodosSelg() {
    var abiertos = 0;
    var self = this;
    document.querySelectorAll('.selg-dd').forEach(function (dd) {
      var menu = dd.querySelector('.selg-dd__menu');
      if (menu && !menu.hidden) abiertos++;
      self._cerrarSelg(dd);
    });
    return abiertos;
  }

  // ── Lo que se ve ────────────────────────────────────────────────────────

  /** Escribe en el botón lo que vale el campo oculto (o "Seleccione..." si
   *  está vacío) y marca en el menú la opción elegida. */
  _actualizarLabelSelg(dd) {
    var native = document.getElementById(dd.getAttribute('data-selg-dd'));
    var valor = dd.querySelector('.selg-dd__value');
    if (!native || !valor) return;
    var texto = '';
    var hayOpciones = true;
    if (native.type === 'date') {
      var p = (native.value || '').split('-');
      if (p.length === 3) texto = p[2] + '/' + p[1] + '/' + p[0];
    } else if (native.type === 'time') {
      // 📦1216 · La hora es OPCIONAL: vacía se lee "Sin hora", no
      // "Seleccione...". Con valor se muestra en 24 h, tal cual se guarda.
      texto = native.value || 'Sin hora';
    } else if (native.tagName === 'SELECT') {
      // Se muestra el TEXTO de la opción ("Todos los cargos"), no el valor
      // interno: el valor es lo que se guarda, el texto es lo que se lee.
      hayOpciones = !!(native.options && native.options.length);
      var op = hayOpciones ? native.options[native.selectedIndex] : null;
      texto = op ? op.text : (native.value || '');
    } else if (native.value) {
      texto = native.value;
    }
    // Un <select> que todavía no tiene opciones (los filtros se pueblan por
    // código) conserva el texto inicial del botón.
    if (texto) valor.textContent = texto;
    else if (hayOpciones) valor.textContent = 'Seleccione...';
    dd.querySelectorAll('.selg-dd__option').forEach(function (op) {
      var activa = op.getAttribute('data-value') === (native.value || '');
      op.classList.toggle('selg-dd__option--active', activa);
    });
  }

  /** Re-sincroniza las etiquetas de los desplegables. Se llama cuando un
   *  valor cambia FUERA del desplegable (las opciones de los filtros se
   *  pueblan por código, el clic de una card cambia el estado, el modal se
   *  abre con un valor): sin esto el botón mostraría una cosa y el filtro
   *  filtraría por otra. */
  _syncSelgPickers() {
    var self = this;
    document.querySelectorAll('.selg-dd').forEach(function (dd) { self._actualizarLabelSelg(dd); });
  }

  /** Pinta el calendario del menú de la fecha: mes en curso, navegación con
   *  chevrons, día de hoy marcado y el día elegido en azul. */
  _pintarCalendarioSelg(dd) {
    var native = document.getElementById(dd.getAttribute('data-selg-dd'));
    var menu = dd.querySelector('.selg-dd__menu');
    if (!native || !menu) return;
    var hoy = new Date();
    var vista = (dd.getAttribute('data-selg-view') || '').split('-');
    var y = parseInt(vista[0], 10);
    var m = parseInt(vista[1], 10);
    if (isNaN(y) || isNaN(m)) {
      if (native.value) {
        var p = native.value.split('-');
        y = parseInt(p[0], 10);
        m = parseInt(p[1], 10) - 1;
      } else {
        y = hoy.getFullYear();
        m = hoy.getMonth();
      }
      dd.setAttribute('data-selg-view', y + '-' + m);
    }
    var isoHoy = hoy.getFullYear() + '-' +
      String(hoy.getMonth() + 1).padStart(2, '0') + '-' +
      String(hoy.getDate()).padStart(2, '0');
    var celdas = this._buildMonthGridSelg(y, m);
    var dias = '';
    celdas.forEach(function (c) {
      var clases = ['selg-cal__day'];
      if (!c.inMonth) clases.push('selg-cal__day--out');
      if (c.iso === native.value) clases.push('selg-cal__day--sel');
      if (c.iso === isoHoy) clases.push('selg-cal__day--today');
      dias += '<button type="button" class="' + clases.join(' ') +
        '" data-selg-accion="dia" data-iso="' + c.iso + '">' + c.day + '</button>';
    });
    menu.innerHTML =
      '<div class="selg-cal__head">' +
        '<button type="button" class="selg-cal__nav" data-selg-accion="mes" data-selg-delta="-1" aria-label="Mes anterior">&#8249;</button>' +
        '<span class="selg-cal__label">' + SELG_MESES_F[m] + ' ' + y + '</span>' +
        '<button type="button" class="selg-cal__nav" data-selg-accion="mes" data-selg-delta="1" aria-label="Mes siguiente">&#8250;</button>' +
      '</div>' +
      '<div class="selg-cal__week"><span>L</span><span>M</span><span>X</span><span>J</span><span>V</span><span>S</span><span>D</span></div>' +
      '<div class="selg-cal__grid">' + dias + '</div>' +
      '<div class="selg-cal__foot">' +
        '<button type="button" class="selg-cal__btn" data-selg-accion="limpiar">Limpiar</button>' +
        '<button type="button" class="selg-cal__btn" data-selg-accion="hoy">Hoy</button>' +
      '</div>';
  }

  /** 📦1216 · Los horarios de 06:00 a 18:00 en pasos de 15 minutos: 49
   *  casillas (12 horas × 4 + la de las 18:00). Pura: sin this y sin DOM,
   *  el test la ejecuta. */
  _buildTimeSlotsSelg() {
    var slots = [];
    for (var h = 6; h <= 18; h++) {
      for (var m = 0; m < 60; m += 15) {
        if (h === 18 && m !== 0) break;
        slots.push(String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0'));
      }
    }
    return slots;
  }

  /** 📦1216 · Pinta la rejilla de horarios del menú de una hora. El valor
   *  que ya tenga el campo siempre queda alcanzable (aunque no caiga en la
   *  rejilla). El botón "Sin hora" limpia el campo (la hora es opcional). */
  _pintarHorasSelg(dd) {
    var native = document.getElementById(dd.getAttribute('data-selg-dd'));
    var menu = dd.querySelector('.selg-dd__menu');
    if (!native || !menu) return;
    var slots = this._buildTimeSlotsSelg();
    if (native.value && slots.indexOf(native.value) === -1) {
      slots = [native.value].concat(slots);
    }
    var html = '<div class="selg-horas">';
    slots.forEach(function (s) {
      html += '<button type="button" class="selg-dd__option selg-hora"' +
        ' data-selg-accion="hora" data-value="' + s + '">' + s + '</button>';
    });
    html += '</div>' +
      '<div class="selg-cal__foot">' +
        '<button type="button" class="selg-cal__btn" data-selg-accion="limpiar">Sin hora</button>' +
      '</div>';
    menu.innerHTML = html;
  }

  /** 📦1216 · La rejilla de horas arranca mostrando la hora que ya tiene el
   *  campo; si está vacía, la primera casilla. Va después de abrir el menú:
   *  mientras está oculto no tiene medidas y el scroll no aplicaría. */
  _centrarHorasSelg(dd) {
    var menu = dd.querySelector('.selg-dd__menu');
    if (!menu) return;
    var grid = menu.querySelector('.selg-horas');
    var activa = grid
      ? (grid.querySelector('.selg-dd__option--active') ||
        grid.querySelector('.selg-dd__option'))
      : null;
    if (!grid || !activa) return;
    grid.scrollTop = Math.max(0, (activa.offsetTop - grid.offsetTop) -
      (grid.clientHeight / 2) + (activa.offsetHeight / 2));
  }

  /** Pinta la lista de opciones. Se LEEN del <select> nativo (que queda oculto
   *  y es la fuente de verdad): el desplegable no escribe su propia lista, así
   *  que no puede quedar desactualizado con el campo. Si el valor que ya tiene
   *  el campo no está en la lista, se agrega igual: el usuario tiene que poder
   *  ver lo que hay y corregirlo. */
  _pintarOpcionesSelg(dd) {
    var self = this;
    var native = document.getElementById(dd.getAttribute('data-selg-dd'));
    var menu = dd.querySelector('.selg-dd__menu');
    if (!menu || !native || !native.options) return;
    var html = '';
    var hayActual = false;
    Array.from(native.options).forEach(function (op) {
      if (op.value === native.value) hayActual = true;
      html += '<button type="button" class="selg-dd__option"' +
        ' data-selg-accion="opcion" data-value="' + self._escHtml(op.value) + '">' +
        self._escHtml(op.text) + '</button>';
    });
    if (native.value && !hayActual) {
      html = '<button type="button" class="selg-dd__option"' +
        ' data-selg-accion="opcion" data-value="' + self._escHtml(native.value) + '">' +
        self._escHtml(native.value) + '</button>' + html;
    }
    menu.innerHTML = html;
  }

  destroy() {
    if (this._onKey) document.removeEventListener('keydown', this._onKey);
    // 📦1157 · Los listeners de documento de los desplegables también se van.
    if (this._selgDocClick) {
      document.removeEventListener('click', this._selgDocClick);
      document.removeEventListener('scroll', this._selgDocScroll, true);
      this._selgDocClick = null;
      this._selgDocScroll = null;
    }
    this._cerrarMenu();
    // 📦1155 · el expediente vive en document.body: se retira al desmontar la vista
    var panel = document.getElementById('selg-exp');
    if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
  }

  // ─── El diálogo de confirmación (advertencias del cap. 7.2 y export
  // sin período acotado, cap. 10.3) ──────────────────────────────────────
  // 📦1154 · Ningún modal de esta vista se cierra de una: el clic por
  // fuera (o un arrastre que termina afuera), la X, Cancelar y Esc preguntan
  // antes de descartar. Guardar cierra directo: ahí no hay nada que descartar.
  _cerrarConPregunta(backdrop, cerrar) {
    if (!backdrop || !backdrop.parentNode) return;
    if (document.getElementById('selg-confirm-backdrop')) return;   // ya hay una pregunta
    this._confirmar(
      'Si escribiste algo, se va a descartar.',
      cerrar,
      { titulo: '¿Cerrar el formulario?', no: 'Seguir editando', si: 'Cerrar sin guardar' }
    );
  }

  _confirmar(mensaje, onOk, opts) {
    // 📦1154 · El título y las etiquetas se pueden cambiar.
    opts = opts || {};
    var titulo = opts.titulo || 'Confirmar';
    var textoNo = opts.no || 'Cancelar';
    var textoSi = opts.si || 'Continuar';
    var html = '<div class="selg-modal-backdrop" id="selg-confirm-backdrop">' +
      '<div class="ct-modal selg-modal selg-modal--sm" role="alertdialog" aria-modal="true">' +
        '<div class="ct-modal__head"><div><h2 class="ct-modal__title">' + this._escHtml(titulo) + '</h2></div>' +
        '<button class="ct-modal__close" type="button" aria-label="Cerrar">×</button></div>' +
        '<div class="ct-modal__body"><p class="selg-confirm__p">' + this._escHtml(mensaje) + '</p></div>' +
        '<div class="ct-modal__foot">' +
          '<button class="ct-btn ct-btn--ghost" type="button" data-action="no">' + this._escHtml(textoNo) + '</button>' +
          '<button class="ct-btn ct-btn--primary" type="button" data-action="yes">' + this._escHtml(textoSi) + '</button>' +
        '</div>' +
      '</div></div>';
    var wrap = document.createElement('div');
    wrap.innerHTML = html;
    var backdrop = wrap.firstChild;
    document.body.appendChild(backdrop);
    var cerrar = function () { if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop); };
    var cancelar = function () { cerrar(); if (typeof opts.onNo === 'function') opts.onNo(); };
    backdrop.querySelector('.ct-modal__close').onclick = cancelar;
    backdrop.querySelector('[data-action="no"]').onclick = cancelar;
    backdrop.onclick = function (e) { if (e.target === backdrop) cancelar(); };
    backdrop.querySelector('[data-action="yes"]').onclick = function () {
      cerrar();
      if (typeof onOk === 'function') onOk();
    };
  }

  // ─── Utilidades ───────────────────────────────────────────────────────────
  get _toast() {
    if (window.parent && window.parent.GestionHumanaToast) return window.parent.GestionHumanaToast;
    if (window.GestionHumanaToast) return window.GestionHumanaToast;
    var k = (window.parent && window.parent.KAIRToast) ? window.parent.KAIRToast : window.KAIRToast;
    if (k) return k;
    return {
      success: function () {}, error: function () {}, warning: function () {},
      info: function () {}, show: function () {}
    };
  }

  _ok(msg) { if (this._toast.success) this._toast.success(msg); }
  _error(msg) { if (this._toast.error) this._toast.error(msg); }

  _escHtml(s) {
    if (s == null) return '';
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  _iniciales(nombre) {
    var p = String(nombre || '').trim().split(/\s+/);
    if (!p.length || !p[0]) return '—';
    var a = p[0].charAt(0);
    var b = p.length > 1 ? p[p.length - 1].charAt(0) : p[0].charAt(1) || '';
    return (a + b).toUpperCase();
  }

  _hoyIso() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' +
      String(d.getDate()).padStart(2, '0');
  }

  _fechaUI(iso) {
    if (!iso) return '—';
    var p = String(iso).split('-');
    if (p.length !== 3) return iso;
    return p[2] + '/' + p[1] + '/' + p[0];
  }

  _fechaCorta(iso) {
    if (!iso) return '';
    var p = String(iso).split('-');
    if (p.length !== 3) return iso;
    return p[2] + '-' + p[1];
  }

  _celularBonito(c) {
    var n = String(c || '');
    if (n.length !== 10) return n;
    return n.slice(0, 3) + ' ' + n.slice(3, 6) + ' ' + n.slice(6);
  }

  // ─── Iconos SVG inline (cap. 10.2: nada de imágenes raster) ──────────
  _iconoCheck() {
    return '<svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
  }
  _iconoCheckGrande() {
    return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 11 3 3 8-8"/><path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/></svg>';
  }
  _iconoReloj() {
    return '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 7v5l3 2"/></svg>';
  }
  _iconoCalendario() {
    return '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="3"/><path d="M8 3v4"/><path d="M16 3v4"/><path d="M4 10h16"/></svg>';
  }
  _iconoTelefono() {
    return '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 3h3l1.5 4-2 1.5a12 12 0 0 0 6.5 6.5l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.5 5.2 2 2 0 0 1 6.5 3Z"/></svg>';
  }
  _iconoWhatsapp() {
    return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a9 9 0 0 1 9 9 9 9 0 0 1-9 9c-1.6 0-3.1-.4-4.4-1.1L3 21l1.2-4.4A9 9 0 0 1 12 3Z"/></svg>';
  }
  _iconoSobre() {
    return '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m3 7 9 6 9-6"/></svg>';
  }
  _iconoId() {
    return '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="3"/><path d="M9 8h6"/><path d="M9 12h6"/><path d="M9 16h3"/></svg>';
  }
  _iconoInfo() {
    return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 8v4.5"/><path d="M12 16h.01"/></svg>';
  }
  _iconoExamen() {
    return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.5 4.5h9a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2Z"/><path d="M10 3v3h4V3"/><path d="M9.5 11h5"/><path d="M9.5 14.5h5"/></svg>';
  }
  _iconoDocumento() {
    return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6.5C4 5 5 4 6.5 4h11C19 4 20 5 20 6.5v11c0 1.5-1 2.5-2.5 2.5h-11C5 20 4 19 4 17.5Z"/><path d="M8.5 10.5h7"/><path d="M8.5 14h4.5"/></svg>';
  }
  _iconoPuntos() {
    return '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg>';
  }
  _iconoMas() {
    return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg>';
  }
  _iconoBandeja() {
    return '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 13h5l1.5 3h5L16 13h5"/><path d="M5.5 5h13l2.5 8v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5Z"/></svg>';
  }
}

window.SeleccionComponent = SeleccionComponent;
