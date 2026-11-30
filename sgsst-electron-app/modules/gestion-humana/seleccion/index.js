// modules/gestion-humana/seleccion/index.js
// 📦1136 · Vista "Selección" — el tablero de candidatos en las etapas 1 a 3 del
// proceso de ingreso (Memo, Contacto y Exámenes Médicos).
//
// POR QUÉ ES UNA SUBCLASE Y NO UNA COPIA: el pipeline de 6 pasos, el modal de
// detalle, los soportes por paso y el alta de contratación ya existen y están
// probados en "Contratación" (1.356 líneas). Copiarlos sería duplicar toda esa
// maquinaria para que se desincronice. Esta vista ES el mismo componente con
// otro ÁMBITO: el de los candidatos que todavía están en selección.
//
//   · "Selección"    → en proceso y con paso actual 1 a 3 (memo, contacto, exámenes).
//   · "Contratación" → en proceso con paso actual 4 a 6, más los completados.
//
// 0 BACKEND: `gh:list-contrataciones` ya devuelve `pasoActual` y, por paso, su
// booleano y su fecha (`memoRecibido`/`memoFecha`, `contactoRealizado`/
// `contactoFecha`, `examenesProgramados`/`examenesFecha`...). El tablero se arma
// filtrando en el front.
//
// La tarjeta se hace sobre las clases `ct-` del componente base (es el mismo
// componente) y suma las suyas `sel-` para el tablero de 3 columnas.

class SeleccionComponent extends ContratacionComponent {

  // Las 3 etapas que son de la selección (las otras 3 son de la Contratación).
  static get ETAPAS() {
    return [
      { num: 1, label: 'Memo por recibir',        short: 'Memo',     icon: 'fa-envelope' },
      { num: 2, label: 'Por contactar',           short: 'Contacto', icon: 'fa-phone' },
      { num: 3, label: 'Exámenes por coordinar',  short: 'Exámenes', icon: 'fa-stethoscope' }
    ];
  }

  // ─── Ámbito ─────────────────────────────────────────────────────────────
  // 📦1136 · La selección es lo que está EN PROCESO y todavía no pasó del paso 3.
  // (La clase base, "Contratación", se queda con las etapas 4 a 6 y los completados.)
  _scopeFilter(c) {
    if (!c || c.estado !== 'en_proceso') return false;
    return (c.pasoActual || 1) <= 3;
  }

  // ─── HTML propio ────────────────────────────────────────────────────────
  async _fetchHtml() {
    try {
      var r = await fetch('modules/gestion-humana/seleccion/index.html');
      if (r.ok) return await r.text();
    } catch (e) { console.warn('[Seleccion] fetch HTML falló, usando fallback inline:', e.message); }
    // Fallback inline: DEBE coincidir con seleccion/index.html.
    return '<div class="ct-wrapper" id="sel-wrapper">' +
      '<div class="ct-kpi-section"><div id="ct-kpi-bar" class="ct-kpi-bar gh-cards"></div></div>' +
      '<div class="ct-section-head">' +
        '<div class="ct-section-head__text"><h2 class="ct-section-head__title">Candidatos en selección</h2>' +
        '<p class="ct-section-head__sub">Etapas 1 a 3 del ingreso: memo, contacto y exámenes médicos</p></div>' +
        '<button id="ct-new-btn" class="ct-btn ct-btn--primary" type="button"><i class="fas fa-plus"></i> Nueva Contratación</button>' +
      '</div>' +
      '<div class="sel-board">' +
        '<div class="sel-col" data-sel-col="1"><div class="sel-col__head">' +
          '<span class="sel-col__icon"><i class="fas fa-envelope"></i></span>' +
          '<span class="sel-col__title">Memo por recibir</span>' +
          '<span class="sel-col__count" data-sel-count>(0)</span></div>' +
          '<div class="sel-col__body" data-sel-body></div></div>' +
        '<div class="sel-col" data-sel-col="2"><div class="sel-col__head">' +
          '<span class="sel-col__icon"><i class="fas fa-phone"></i></span>' +
          '<span class="sel-col__title">Por contactar</span>' +
          '<span class="sel-col__count" data-sel-count>(0)</span></div>' +
          '<div class="sel-col__body" data-sel-body></div></div>' +
        '<div class="sel-col" data-sel-col="3"><div class="sel-col__head">' +
          '<span class="sel-col__icon"><i class="fas fa-stethoscope"></i></span>' +
          '<span class="sel-col__title">Exámenes por coordinar</span>' +
          '<span class="sel-col__count" data-sel-count>(0)</span></div>' +
          '<div class="sel-col__body" data-sel-body></div></div>' +
      '</div>' +
    '</div>';
  }

  // ─── KPIs de la selección ───────────────────────────────────────────────
  _kpisSeleccion() {
    var porPaso = { 1: 0, 2: 0, 3: 0 };
    this.contrataciones.forEach(function (c) {
      var p = c.pasoActual || 1;
      if (porPaso[p] !== undefined) porPaso[p]++;
    });
    return {
      total: this.contrataciones.length,
      memo: porPaso[1],
      contacto: porPaso[2],
      examenes: porPaso[3]
    };
  }

  // 📦1144 · Las CARDS v2 de la vista (el mismo lenguaje del Dashboard):
  // 4 cards que cuentan las etapas 1 a 3. Cada curva es REAL: el bridge
  // escribe la fecha de cada paso cuando se marca (memo_fecha,
  // contacto_fecha, examenes_fecha), asi que el avance de cada etapa se
  // cuenta por mes de verdad.
  _renderCards() {
    var bar = this.container.querySelector('#ct-kpi-bar');
    if (!bar || !window.GHKpiCards) return;
    var self = this;
    window.GHKpiCards.render(bar, this._cardsSeleccion(), function (vista, item) {
      self._irA(item.ancla);
    });
  }

  // 📦1144 · Las 4 cards de la selección.
  _cardsSeleccion() {
    var cs = this.contrataciones || [];
    var k = this._kpisSeleccion();
    var f = window.GHKpiCards.fmt;
    var ultimoMes = function (serie) { return (serie && serie.length) ? (serie[11] || 0) : 0; };
    // Las series: cada etapa, el mes en que se AVANZO por ella.
    var iniciados = window.GHKpiCards.serie12Meses(cs, function (c) { return c.createdAt || c.fechaIngreso; });
    var memos = window.GHKpiCards.serie12Meses(cs, function (c) { return c.memoFecha; });
    var contactos = window.GHKpiCards.serie12Meses(cs, function (c) { return c.contactoFecha; });
    var examenes = window.GHKpiCards.serie12Meses(cs, function (c) { return c.examenesFecha; });
    return [
      {
        clave: 'sel-total',
        sparkH: 12,
        label: 'Candidatos en selección',
        value: k.total,
        chipTone: k.total > 0 ? 'ok' : 'slate',
        chipTexto: k.total > 0 ? f(ultimoMes(iniciados)) + ' este mes' : 'Sin candidatos',
        sub: 'candidatos que entraron · últimos 12 meses',
        serie: iniciados,
        pieTexto: 'Ver el tablero',
        ancla: '.sel-board'
      },
      {
        clave: 'sel-memo',
        sparkH: 12,
        label: 'Memo por recibir',
        value: k.memo,
        chipTone: k.memo > 0 ? 'warn' : 'ok',
        chipTexto: k.memo > 0 ? f(ultimoMes(memos)) + ' este mes' : 'Al dia',
        sub: 'memos recibidos · últimos 12 meses',
        serie: memos,
        pieTexto: 'Ver candidatos',
        ancla: '[data-sel-col="1"]'
      },
      {
        clave: 'sel-contacto',
        sparkH: 12,
        label: 'Por contactar',
        value: k.contacto,
        chipTone: k.contacto > 0 ? 'warn' : 'ok',
        chipTexto: k.contacto > 0 ? f(ultimoMes(contactos)) + ' este mes' : 'Al dia',
        sub: 'contactos realizados · últimos 12 meses',
        serie: contactos,
        pieTexto: 'Ver candidatos',
        ancla: '[data-sel-col="2"]'
      },
      {
        clave: 'sel-examenes',
        sparkH: 12,
        label: 'Exámenes por coordinar',
        value: k.examenes,
        chipTone: k.examenes > 0 ? 'warn' : 'ok',
        chipTexto: k.examenes > 0 ? f(ultimoMes(examenes)) + ' este mes' : 'Al dia',
        sub: 'exámenes programados · últimos 12 meses',
        serie: examenes,
        pieTexto: 'Ver candidatos',
        ancla: '[data-sel-col="3"]'
      }
    ];
  }

  // 📦1144 · El pie de la card lleva a la sección de la MISMA pantalla que
  // explica ese número: baja a la columna del tablero y la marca un
  // instante (la clase la quita este mismo temporizador).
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

  // ─── El tablero: una columna por etapa ──────────────────────────────────
  _renderEnProceso() {
    var self = this;
    var cols = this.container.querySelectorAll('[data-sel-col]');
    if (!cols.length) return;

    var porPaso = { 1: [], 2: [], 3: [] };
    this.contrataciones.forEach(function (c) {
      var p = c.pasoActual || 1;
      if (!porPaso[p]) porPaso[p] = [];
      porPaso[p].push(c);
    });

    cols.forEach(function (col) {
      var num = parseInt(col.getAttribute('data-sel-col'), 10);
      var cont = col.querySelector('[data-sel-body]');
      var countEl = col.querySelector('[data-sel-count]');
      var lista = porPaso[num] || [];
      if (countEl) countEl.textContent = '(' + lista.length + ')';
      if (!cont) return;
      if (lista.length === 0) {
        cont.innerHTML = '<div class="sel-empty">Sin candidatos en esta etapa</div>';
        return;
      }
      cont.innerHTML = lista.map(function (c) { return self._renderCandidatoCard(c); }).join('');
      cont.querySelectorAll('.sel-card').forEach(function (card) {
        card.onclick = function () { self._openDetailModal(card.getAttribute('data-id')); };
      });
    });
  }

  // ─── La tarjeta del candidato ───────────────────────────────────────────
  _renderCandidatoCard(c) {
    var initials = this._initials(c.nombres, c.apellidos);
    var avatarBg = this._avatarColor(c.cedula || c.id);
    var sedeNombre = c.sedeId && this.sedesById[c.sedeId] ? this.sedesById[c.sedeId].nombre : '';
    return '<div class="sel-card" data-id="' + this._escHtml(c.id) + '">' +
      '<div class="sel-card__head">' +
        '<div class="ct-avatar" style="background:' + avatarBg + ';">' + this._escHtml(initials) + '</div>' +
        '<div class="sel-card__text">' +
          '<div class="sel-card__name">' + this._escHtml((c.nombres || '') + ' ' + (c.apellidos || '')) + '</div>' +
          '<div class="sel-card__meta">' + this._escHtml((c.cargo || '—') + (sedeNombre ? ' · ' + sedeNombre : '')) + '</div>' +
        '</div>' +
      '</div>' +
      '<div class="sel-steps">' + this._renderEtapas(c) + '</div>' +
      '<div class="sel-card__foot">' +
        '<span class="sel-card__fact"><i class="fas fa-calendar"></i> Ingreso ' + this._fmtDate(c.fechaIngreso) + '</span>' +
        '<span class="sel-card__fact"><i class="fas fa-id-card"></i> ' + (c.cedula ? this._escHtml(c.cedula) : 'Sin cédula') + '</span>' +
      '</div>' +
    '</div>';
  }

  // Las 3 etapas con su estado y su fecha (lo que ya está, no lo que falta).
  _renderEtapas(c) {
    var self = this;
    return SeleccionComponent.ETAPAS.map(function (e) {
      var done = c[self._pasoBoolKey(e.num)] === 1;
      var fecha = c[self._pasoFechaKey(e.num)];
      return '<div class="sel-step ' + (done ? 'sel-step--done' : 'sel-step--pending') + '">' +
        '<span class="sel-step__mark"><i class="fas ' + (done ? 'fa-check' : 'fa-circle') + '"></i></span>' +
        '<span class="sel-step__label">' + self._escHtml(e.short) + '</span>' +
        '<span class="sel-step__date">' + (done ? self._fmtDate(fecha) : '—') + '</span>' +
      '</div>';
    }).join('');
  }
}

window.SeleccionComponent = SeleccionComponent;
