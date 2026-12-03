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

    this._wireToolbar();
    this._wireTeclado();

    // Estado de carga (cap. 6.6): skeleton de la toolbar y 5 filas.
    this._pintarSkeleton();
    await this._cargar();

    if (self.lente === 'tablero') self._cambiarLente('tablero');
  }

  async _fetchHtml() {
    try {
      var r = await fetch('modules/gestion-humana/seleccion/index.html');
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
        '<select id="selg-periodo" class="selg-select" aria-label="Filtrar por período"></select>' +
        '<select id="selg-cargo" class="selg-select" aria-label="Filtrar por cargo"></select>' +
        '<select id="selg-estado" class="selg-select" aria-label="Filtrar por estado"></select>' +
        '<button type="button" class="selg-btn selg-btn--ghost" id="selg-bajas" aria-pressed="false">Dados de baja (0)</button>' +
        '<button type="button" class="selg-btn selg-btn--ghost" id="selg-exportar">Exportar</button>' +
        '<button type="button" class="selg-btn selg-btn--ghost" id="selg-importar">Importar CSV</button>' +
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
        '<div class="selg-foot"><span id="selg-conteo"></span><span id="selg-paginacion"></span></div>' +
      '</section>' +
      '<section class="selg-panel" id="selg-panel-tablero" data-selg-panel="tablero" hidden>' +
        '<div class="selg-board" id="selg-board"></div>' +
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
        this._mostrarError((r && r.error && r.error.message) || 'No se pudo leer el seguimiento.');
        return null;
      }
      var d = r.data || {};
      this.aspirantes = d.aspirantes || [];
      this.bajas = d.bajas || [];
      this.motivosBaja = d.motivosBaja || [];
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
    // los iniciados por su fecha de inicio y los contratados por la fecha en
    // que se decidió el apto (de ahí sale `aptoEstado`). El que no tenga esa
    // fecha no entra en la curva, y sin dato la curva dibuja la línea de
    // puntos: nunca un 0 inventado.
    var iniciados = H.serie12Meses(this.aspirantes, function (a) { return a.fechaInicio; });
    var contratados = H.serie12Meses(this.aspirantes.filter(function (a) {
      return a.aptoEstado === 'contratado';
    }), function (a) { return a.etapas && a.etapas.apto ? a.etapas.apto.fecha : null; });

    var en12 = iniciados.reduce(function (n, v) { return n + v; }, 0);
    var conPruebas = Math.max(0, nAsp - nPruebas);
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
        chipTexto: nPruebas > 0 ? f(conPruebas) + ' con pruebas' : 'Al día',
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

  // El chip de "Examenes por coordinar" muestra la fecha de la ventana de
  // exams (cap. 6.2: el fixture muestra "01-12").
  _chipExamenes() {
    var fechas = [];
    this.aspirantes.forEach(function (a) {
      var ex = a.etapas && a.etapas.examenes;
      if (ex && ex.estado === 'programado' && ex.fecha) fechas.push(ex.fecha);
    });
    if (!fechas.length) return 'Al dia';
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
      this._avisarFiltro(this.filtros.estado ? 'Mostrando solo los contratados.' : 'Filtro de estado quitado.');
    } else {
      return;
    }
    this.pagina = 1;
    this._renderTabla();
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
  }

  // La lista que ve el usuario: dataset + filtros de la vista.
  _visibles() {
    var f = this.filtros;
    // 📦1153 · En "Dados de baja" la lista sale de las bajas.
    if (this.verBajas) return this._visiblesBajas();
    var lista = this.aspirantes.slice();
    if (this.periodo && this.periodo !== 'todos') {
      lista = lista.filter(function (a) {
        return a.fechaInicio && a.fechaInicio.substring(0, 7) === this.periodo;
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
        return !(ct && ct.estado === 'realizado');
      });
    }
    if (f.pruebas) {
      lista = lista.filter(function (a) {
        return !a.etapas || !a.etapas.pruebas || a.etapas.pruebas.estado !== 'realizado';
      });
    }
    if (f.examenes) {
      lista = lista.filter(function (a) {
        var ex = a.etapas && a.etapas.examenes;
        return a.aptoEstado === 'contratado' && (!ex || ex.estado !== 'realizado');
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

  // Los 4 puntos de avance (cap. 6.3 y 9.2).
  _puntosAvance(a, sinEtiqueta) {
    var etapas = a.etapas || {};
    var actual = a.etapaActual;
    var self = this;
    var puntos = ['pruebas', 'entrevista', 'apto', 'examenes'].map(function (k) {
      var et = etapas[k] || { estado: 'pendiente' };
      var clase, marca;
      if (et.estado === 'realizado') { clase = 'done'; marca = self._iconoCheck(); }
      else if (k === actual || et.estado === 'en_curso' || et.estado === 'programado') {
        clase = 'cur'; marca = self._inicialEtapa(k);
      } else { clase = 'todo'; marca = ''; }
      return '<span class="selg-dot selg-dot--' + clase + '" aria-hidden="true">' + marca + '</span>';
    });
    void self;
    return '<span class="selg-dots">' + puntos.join('') +
      (sinEtiqueta ? '' : '<span class="selg-dots__l">' + this._escHtml(a.etiquetaActual || '') + '</span>') +
      '</span>';
  }

  _inicialEtapa(k) {
    return { pruebas: 'P', entrevista: 'E', apto: 'A', examenes: 'E', memo: 'M', contacto: 'C', contratacion: 'C' }[k] || '';
  }

  _badgeApto(a) {
    if (a.aptoEstado === 'contratado') {
      return '<span class="selg-badge selg-badge--green">CONTRATADO</span>';
    }
    if (a.aptoEstado === 'puntaje' && a.aptoPuntaje != null) {
      return '<span class="selg-badge selg-badge--slate">' + this._escHtml(String(a.aptoPuntaje)) + '</span>';
    }
    return '<span class="selg-vacio">—</span>';
  }

  // El chip de próximo contacto: azul mientras sea hoy o futuro, ámbar si
  // venció y la contratación no está realizada (cap. 7.4).
  _chipEstado(a) {
    if (!a.proximoContacto) return '<span class="selg-vacio">—</span>';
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
      { num: 2, etapa: 'contacto', titulo: '2 · Por contactar', icono: this._iconoDocumento() },
      { num: 3, etapa: 'pruebas', titulo: '3 · Pruebas', icono: this._iconoCheckGrande() },
      { num: 4, etapa: 'apto', titulo: '4 · Apto por definir', icono: this._iconoInfo() },
      { num: 5, etapa: 'examenes', titulo: '5 · Exámenes médicos', icono: this._iconoExamen() },
      { num: 6, etapa: 'contratacion', titulo: '6 · Contratado', icono: this._iconoCheckGrande() }
    ];
  }

  // La columna de un aspirante = su etapa actual (cap. 4.6 y 8.5).
  _columnaDe(a) {
    switch (a.etapaActual) {
      case 'memo': return 1;
      case 'contacto': return 2;
      case 'pruebas': return 3;
      case 'entrevista': return 4;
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
    var lista = this._visibles();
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
      '<span class="selg-dots selg-dots--kb">' + this._puntosAvance(a, true) + '</span>' +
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
    var mensaje = 'Mover a ' + this._etiquetaEtapa(etapaDestino) +
      ' registra el avance de ' + this._etiquetaEtapa(origen) + ' con la fecha de hoy.';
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
    var lista = this._visibles();
    var obs = a.observacion || '';

    var maestro = lista.map(function (x) {
      var et = x.etapas || {};
      var actual = x.etapaActual;
      var previo = this._etapaPrevia(actual);
      var p1 = et[actual] && et[actual].estado === 'realizado' ? 'done' : 'cur';
      var p2 = et[previo] && et[previo].estado === 'realizado' ? 'done' : 'todo';
      var sel = x.id === a.id ? ' is-selected' : '';
      return '<button type="button" class="selg-ml-row' + sel + '" data-id="' + this._escHtml(x.id) + '">' +
        '<span class="selg-av selg-av--xs">' + this._escHtml(this._iniciales(x.nombre)) + '</span>' +
        '<span class="selg-ml-n">' + this._escHtml(x.nombre || '') + '</span>' +
        '<span class="selg-dots selg-dots--md">' +
          '<span class="selg-dot selg-dot--' + p1 + '">' + (p1 === 'done' ? this._iconoCheck() : this._inicialEtapa(actual)) + '</span>' +
          '<span class="selg-dot selg-dot--' + p2 + '">' + (p2 === 'done' ? this._iconoCheck() : '') + '</span>' +
        '</span>' +
      '</button>';
    }, this).join('');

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
        '<div class="selg-ml" role="group" aria-label="Aspirantes">' +
          '<div class="selg-ml__head">Aspirantes · ' + this._escHtml(this._mesEnPalabras(this.periodo || 'todos')) + ' · ' + lista.length + '</div>' +
          '<div class="selg-ml__body">' + maestro + '</div>' +
        '</div>' +
        '<div class="selg-det">' +
          '<div class="selg-det__head">' +
            '<span class="selg-av selg-av--lg">' + this._escHtml(this._iniciales(a.nombre)) + '</span>' +
            '<span><span class="selg-det__n">' + this._escHtml(a.nombre || '') + '</span>' +
            '<span class="selg-det__chips">' + chips + '</span></span>' +
            '<button type="button" class="selg-det__volver" id="selg-volver" aria-label="Cerrar el expediente">Volver</button>' +
          '</div>' +
          '<div class="selg-contact">' + contacto + '</div>' +
          avisoBaja +
          '<div class="selg-tl">' + this._timeline(a, eventos) + '</div>' +
          (a.baja
            ? '<div class="selg-actions">' +
                '<button type="button" class="selg-btn selg-btn--primary" data-selg-accion="restaurar" data-id="' + this._escHtml(a.id) + '">' +
                  this._iconoMas() + 'Restaurar</button>' +
              '</div>'
            : '<div class="selg-actions">' +
                '<button type="button" class="selg-btn selg-btn--primary" data-selg-accion="avance" data-id="' + this._escHtml(a.id) + '">' +
                  this._iconoMas() + 'Registrar avance</button>' +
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

    panel.querySelectorAll('.selg-ml-row').forEach(function (row) {
      row.onclick = function () {
        self._abrirExpediente(row.getAttribute('data-id'), self._filaOrigen);
      };
    });
    var volver = panel.querySelector('#selg-volver');
    if (volver) volver.onclick = function () { self._cerrarExpediente(); };
    panel.querySelectorAll('[data-selg-accion]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        var acc = btn.getAttribute('data-selg-accion');
        var id = btn.getAttribute('data-id');
        if (acc === 'avance') self._modalAvance(id);
        else if (acc === 'observacion') self._modalObservacion(id);
        else if (acc === 'restaurar') {
          var obj = self._buscarEnVista(id);
          if (obj) self._restaurar(obj);
        }
      });
    });
  }

  _etapaPrevia(etapa) {
    var orden = ['memo', 'contacto', 'pruebas', 'entrevista', 'apto', 'examenes', 'contratacion'];
    var i = orden.indexOf(etapa);
    return i > 0 ? orden[i - 1] : 'memo';
  }

  // La línea de tiempo: los eventos (descendente) + el ítem fijo de
  // contratación (cap. 6.4).
  _timeline(a, eventos) {
    var self = this;
    var items = (eventos || []).slice().sort(function (x, y) {
      if (x.fecha === y.fecha) return String(y.createdAt).localeCompare(String(x.createdAt));
      return String(y.fecha).localeCompare(String(x.fecha));
    });

    var html = items.map(function (ev) {
      var est = ev.tipo === 'alta' ? 'done' : (ev.etapa && ev.etapasEstado === 'programado' ? 'sched' : 'done');
      var punto = est === 'sched' ? self._iconoCalendario() : (est === 'cur' ? self._iconoReloj() : self._iconoCheck());
      var titulo = self._tituloEvento(ev);
      var badge = ev.tipo === 'alta' ? ''
        : (self._badgeEvento(ev) || '');
      return '<div class="selg-tl__item">' +
        '<span class="selg-tl__dot selg-tl__dot--' + est + '">' + punto + '</span>' +
        '<span class="selg-tl__date">' + self._escHtml(self._fechaCorta(ev.fecha)) + '</span>' +
        '<div class="selg-tl__body"><b>' + self._escHtml(titulo) +
          (badge ? ' <span class="selg-badge selg-badge--' + badge.tone + '">' + self._escHtml(badge.texto) + '</span>' : '') +
          '</b><span>' + self._escHtml(ev.texto || '') + '</span></div>' +
      '</div>';
    }).join('');

    var ct = a.etapas && a.etapas.contratacion;
    if (!ct || ct.estado !== 'realizado') {
      html += '<div class="selg-tl__item">' +
        '<span class="selg-tl__dot selg-tl__dot--todo">' + this._iconoDocumento() + '</span>' +
        '<span class="selg-tl__date">&nbsp;</span>' +
        '<div class="selg-tl__body"><b>Contratación y firma electrónica</b>' +
        '<span>Se habilita al aprobar exámenes · continúa en la pestaña Contratación</span></div>' +
      '</div>';
    }
    return html;
  }

  _tituloEvento(ev) {
    if (ev.tipo === 'alta') return 'Ingreso del aspirante';
    if (ev.tipo === 'baja') return 'Baja del aspirante';
    if (ev.tipo === 'restauracion') return 'Restauración';
    if (ev.tipo === 'proximo_contacto') return 'Próximo contacto';
    if (ev.tipo === 'observacion') return 'Observación';
    if (ev.etapa === 'contacto') return 'Contacto';
    if (ev.etapa === 'pruebas') return 'Pruebas';
    if (ev.etapa === 'entrevista') return 'Entrevista';
    if (ev.etapa === 'apto') return 'Apto';
    if (ev.etapa === 'examenes') return 'Exámenes médicos ocupacionales';
    if (ev.etapa === 'memo') return 'Memo por recibir';
    if (ev.etapa === 'contratacion') return 'Contratacion';
    return 'Avance';
  }

  _badgeEvento(ev) {
    if (ev.tipo === 'baja') return { tone: 'amber', texto: 'DADO DE BAJA' };
    if (ev.tipo === 'restauracion') return { tone: 'green', texto: 'RESTAURADO' };
    if (ev.etapa === 'examenes') return { tone: 'blue', texto: 'PROGRAMADO' };
    if (ev.etapa === 'apto' && String(ev.texto || '').toUpperCase() === 'CONTRATADO') {
      return { tone: 'green', texto: 'CONTRATADO' };
    }
    if (ev.etapa === 'pruebas' || ev.etapa === 'entrevista') return { tone: 'green', texto: 'REALIZADO' };
    if (ev.etapa === 'apto') return { tone: 'slate', texto: String(ev.texto || '') };
    return null;
  }

  // ═══════════════════════════════════════════════════════════════════
  // MUTACIONES (cap. 7.1)
  // ═══════════════════════════════════════════════════════════════════

  async _avanzar(id, etapa, estado, fecha, resultado, nota) {
    var self = this;
    var r = await window.electronAPI.selRegistrarAvance({
      id: id, etapa: etapa, estado: estado, fecha: fecha,
      resultado: resultado, nota: nota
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
    if (avisos.length) {
      if (this._toast.warning) this._toast.warning(avisos.join(' '));
    } else {
      this._ok('Avance registrado: ' + self._etiquetaEtapa(etapa));
    }
  }

  _etiquetaEtapa(etapa) {
    return {
      memo: 'Memo por recibir', contacto: 'Por contactar', pruebas: 'Pruebas',
      entrevista: 'Entrevista', apto: 'Apto por definir', examenes: 'Exámenes médicos',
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
    var etapas = ['memo', 'contacto', 'pruebas', 'entrevista', 'apto', 'examenes', 'contratacion'];
    var estados = ['pendiente', 'en_curso', 'programado', 'realizado'];
    this._confirmado = false;

    var html = '<div class="selg-modal-backdrop" id="selg-backdrop">' +
      '<div class="ct-modal selg-modal" role="dialog" aria-modal="true" aria-labelledby="selg-modal-titulo">' +
        '<div class="ct-modal__head"><div>' +
          '<h2 class="ct-modal__title" id="selg-modal-titulo">Registrar avance</h2>' +
          '<p class="ct-modal__sub">' + this._escHtml(a.nombre || '') + '</p>' +
        '</div><button class="ct-modal__close" type="button" aria-label="Cerrar">×</button></div>' +
        '<div class="ct-modal__body">' +
          '<label class="selg-field"><span>Etapa</span><select id="selg-av-etapa">' +
            etapas.map(function (e) {
              return '<option value="' + e + '"' + (e === a.etapaActual ? ' selected' : '') + '>' +
                self._escHtml(self._etiquetaEtapa(e)) + '</option>';
            }).join('') +
          '</select></label>' +
          '<label class="selg-field"><span>Estado</span><select id="selg-av-estado">' +
            estados.map(function (e) {
              return '<option value="' + e + '"' + (e === 'realizado' ? ' selected' : '') + '>' + e + '</option>';
            }).join('') +
          '</select></label>' +
          '<label class="selg-field"><span>Fecha del hecho</span>' +
            '<input type="date" id="selg-av-fecha" value="' + this._hoyIso() + '" /></label>' +
          '<label class="selg-field"><span>Resultado (opcional)</span>' +
            '<input type="text" id="selg-av-resultado" maxlength="80" placeholder="REALIZADO, CONTRATADO o el puntaje" /></label>' +
          '<label class="selg-field"><span>Nota (opcional)</span>' +
            '<textarea id="selg-av-nota" rows="3" maxlength="280"></textarea></label>' +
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

    var aviso = backdrop.querySelector('#selg-aviso');
    var boton = backdrop.querySelector('[data-action="save"]');
    boton.onclick = function () {
      var etapa = backdrop.querySelector('#selg-av-etapa').value;
      var estado = backdrop.querySelector('#selg-av-estado').value;
      var fecha = backdrop.querySelector('#selg-av-fecha').value;
      var resultado = backdrop.querySelector('#selg-av-resultado').value.trim();
      var nota = backdrop.querySelector('#selg-av-nota').value.trim();
      if (!fecha) { this._error('La fecha del hecho es obligatoria.'); return; }
      // Las advertencias del cap. 7.2 NO bloquean: se confirman y se sigue.
      var avisos = self._advertenciasTransicion(a, etapa, estado);
      if (avisos.length && !self._confirmado) {
        aviso.hidden = false;
        aviso.textContent = avisos.join(' ');
        self._confirmado = true;
        boton.textContent = 'Continuar';
        return;
      }
      cerrar();
      self._confirmado = false;
      self._avanzar(id, etapa, estado, fecha, resultado || null, nota || null);
    }.bind(this);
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
          '<label class="selg-field"><span>Fecha de inicio</span>' +
            '<input type="date" id="selg-nu-fecha" value="' + this._hoyIso() + '" /></label>' +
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
        '<div class="ct-modal__head"><div><h2 class="ct-modal__title">Importar CSV de la hoja mensual</h2>' +
        '<p class="ct-modal__sub">Archivo › Descargar › CSV, o pega el rango copiado</p></div>' +
        '<button class="ct-modal__close" type="button" aria-label="Cerrar">×</button></div>' +
        '<div class="ct-modal__body">' +
          '<input type="file" id="selg-imp-archivo" accept=".csv,text/csv" />' +
          '<label class="selg-field"><span>O pega el contenido del CSV</span>' +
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
      var lector = new FileReader();
      lector.onload = function () { texto.value = String(lector.result || ''); };
      lector.readAsText(f);
    };

    botonPrev.onclick = async function () {
      var csv = texto.value;
      if (!csv.trim()) { self._error('Elige un archivo o pega el contenido del CSV.'); return; }
      var r = await window.electronAPI.selImportarCSV({
        empresaId: self.companyName, csv: csv, previsualizar: true
      });
      if (!r || !r.success) {
        self._error(r && r.error ? r.error.message : 'No se pudo leer el CSV.');
        return;
      }
      var d = r.data || {};
      prev.hidden = false;
      prev.innerHTML = '<div class="selg-imp__resumen">' +
        (d.filas || []).length + ' filas detectadas · ' + (d.advertencias || []).length + ' advertencias</div>' +
        '<div class="selg-imp__tabla"><table class="selg-table"><thead><tr>' +
          '<th scope="col">Fila</th><th scope="col">Nombre</th><th scope="col">Cédula</th>' +
          '<th scope="col">Cargo</th><th scope="col">Inicio</th><th scope="col">Apto</th>' +
          '<th scope="col">Avisos</th></tr></thead><tbody>' +
        (d.filas || []).map(function (f) {
          var avisos = (d.advertencias || []).filter(function (w) { return w.fila === f.fila; });
          return '<tr><td>' + f.fila + '</td><td>' + self._escHtml(f.nombre || '') + '</td>' +
            '<td>' + self._escHtml(f.cedula || '') + '</td><td>' + self._escHtml(f.cargo || '') + '</td>' +
            '<td>' + self._escHtml(f.fechaInicio || '') + '</td>' +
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
        self._error(r && r.error ? r.error.message : 'No se pudo importar el CSV.');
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
        self._renderEstados();
      };
    }
    var estado = this.container.querySelector('#selg-estado');
    if (estado) {
      estado.onchange = function () {
        self.filtros.estado = estado.value;
        self.pagina = 1;
        self._renderTabla();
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
          '<label class="selg-field"><span>Fecha</span>' +
            '<input type="date" id="selg-pc-fecha" value="' + this._escHtml(a.proximoContacto || '') + '" /></label>' +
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
          '<label class="selg-field"><span>Fecha de inicio</span><input type="date" id="selg-ed-fecha" value="' + this._escHtml(a.fechaInicio || '') + '" /></label>' +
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
          '<label class="selg-field"><span>Motivo de la baja</span>' +
            '<select id="selg-baja-motivo"><option value="">Selecciona un motivo</option>' +
            motivos.map(function (m) {
              return '<option value="' + self._escHtml(m) + '">' + self._escHtml(m) + '</option>';
            }).join('') + '</select></label>' +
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
            '<button type="button" class="selg-btn selg-btn--ghost" data-selg-cta="importar">Importar CSV de la hoja mensual</button>' +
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

  destroy() {
    if (this._onKey) document.removeEventListener('keydown', this._onKey);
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
