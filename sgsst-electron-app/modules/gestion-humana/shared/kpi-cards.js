// modules/gestion-humana/shared/kpi-cards.js
// 📦1142 · Helper compartido de las CARDS v2 (card dentro de card) del modulo
// Gestion Humana.
//
// Aqui vive, UNA sola vez, lo que las dos vistas del modulo necesitan:
//   · la VENTANA DE 12 MESES (la serie) — si se duplica, cada vista cuenta los
//     meses por su cuenta y las curvas dejan de coincidir (trampa 293);
//   · la CURVA (el SVG) — sin dato NO hay curva: se dibuja la linea de puntos,
//     nunca un 0 inventado (trampa 269);
//   · el MARCADO de la card v2 — la EXTERNA (tono suave) envuelve a la INTERNA
//     (clara), que lleva rotulo, valor + chip, bajada y curva. El pie vive en
//     la externa, FUERA de la interna, y es el BOTON (la tarjeta NO es boton).
//
// El Resumen (home) y el Dashboard (vista "Dashboard" del modulo) pintan las
// cards con ESTE helper: una sola estructura y un solo estilo.
//
// 📦1145 · Tambien las pintan el Dashboard de "Gestion del Personal" y las
// vistas de Vacaciones, Permisos y Comunicacion: las SIETE pantallas del
// modulo usan el MISMO lenguaje.
//
// Uso:
//   window.GHKpiCards.render(container, [
//     { clave: 'ingreso', label: 'Procesos de ingreso', value: 12,
//       chipTone: 'ok', chipTexto: '3 este mes', sub: 'Entran 2 esta semana',
//       serie: [0,1,2], pieTexto: 'Ver Contratacion', vista: 'contratacion' }
//   ], function (vista) { ... });   // el pie navega a la vista del modulo
//
// Las clases son las del propio modulo (gh-metric--v2). El CSS vive en
// modules/gestion-humana/gestion-humana-home.css y el index.html lo carga
// siempre, asi que estas cards se ven igual que las del Resumen.

'use strict';

window.GHKpiCards = {
  // 📦1142 · El mes de un hecho. La fecha local (YYYY-MM) se LEE DEL TEXTO:
  // `new Date('2026-12-01')` se parsea como UTC y el dia 1 se correria al mes
  // anterior (trampa 268). Las marcas con hora (created_at / updated_at, en
  // UTC) si se pasan a la fecha local.
  mesDe: function (fecha) {
    if (!fecha) return '';
    var s = String(fecha).trim();
    if (!s) return '';
    if (s.length > 10 && s.charAt(10) === 'T') {
      var d = new Date(s);
      if (isNaN(d.getTime())) return '';
      return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2);
    }
    return s.length >= 7 ? s.slice(0, 7) : '';
  },

  // 📦1142 · La serie de los ultimos 12 meses (el indice 11 es el mes en curso).
  // La cuenta la hace la fecha que le pase cada uno: el mes en que se creo el
  // proceso, el mes en que se cerro, etc. NO es un desglose que sume el numero
  // de la card (trampa 269).
  serie12Meses: function (lista, fechaDe) {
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
      var k = self.mesDe(fechaDe(c));
      if (k && cuenta.hasOwnProperty(k)) cuenta[k]++;
    });
    return claves.map(function (k) { return cuenta[k]; });
  },

  // 📦1142 · La curva de 12 meses. SVG nativo (design_system 5.8): viewBox fijo
  // (200x34) y el CSS pone width:100% + height:auto, asi la curva llena el
  // ancho sin deformarse. Sin dato NO hay curva: se dibuja la linea de puntos.
  //
  // 📦1143 · El alto del viewBox es un PARAMETRO. El Resumen usa el de
  // siempre (34) y el Dashboard pide uno plano (12): sin `preserveAspectRatio`
  // la curva no se deforma, se ve baja y sigue llenando el ancho. El padding y
  // los radios se escalan con el alto, asi el punto final no se sale.
  spark: function (serie, id, alto) {
    var W = 200, H = alto || 34, PADX = 4;
    var PADY = Math.max(2, Math.round(H * 0.147));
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

    // 📦1143 · El radio del punto y del halo se escalan con el alto del viewBox.
    var rHalo = Math.max(3, H * 0.176);
    var rDot = Math.max(2, H * 0.094);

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
      '<circle class="gh-metric__spark__halo" cx="' + last.x.toFixed(1) + '" cy="' + last.y.toFixed(1) + '" r="' + rHalo.toFixed(1) + '" ' +
      'fill="currentColor" opacity="0.16" />' +
      '<circle class="gh-metric__spark__dot" cx="' + last.x.toFixed(1) + '" cy="' + last.y.toFixed(1) + '" r="' + rDot.toFixed(1) + '" ' +
      'fill="currentColor" />' +
      '</svg>';
  },

  // 📦1142 · Un numero en es-CO.
  fmt: function (n) {
    if (n == null) return '—';
    return new Intl.NumberFormat('es-CO').format(n);
  },

  // 📦1142 · Escapa el texto que va dentro del HTML. El texto viene de la app
  // (rotulos y chip), pero el nombre del trabajador puede venir de la base.
  esc: function (t) {
    return String(t == null ? '' : t)
      .split('&').join('&amp;')
      .split('<').join('&lt;')
      .split('>').join('&gt;')
      .split('"').join('&quot;');
  },

  // 📦1142 · El marcado de UNA card v2. La estructura es la misma del Resumen
  // (que ya la usaba): el pie queda FUERA de la interna, asi el boton es el pie
  // y no la tarjeta entera.
  htmlCard: function (m) {
    var numStr = this.fmt(m.value);
    var fracStr = (typeof m.total === 'number' && m.total > 0)
      ? '<small class="gh-metric__total">/' + this.fmt(m.total) + '</small>' : '';
    return '<article class="gh-metric gh-metric--v2 gh-metric--' + (m.chipTone || 'ok') + '" data-gh-metric="' + this.esc(m.clave) + '">' +
      '<div class="gh-metric__inner">' +
        '<span class="gh-metric__label">' + this.esc(m.label) + '</span>' +
        '<div class="gh-metric__top">' +
          '<span class="gh-metric__value">' + numStr + fracStr + '</span>' +
          '<span class="gh-metric__chip gh-metric__chip--' + (m.chipTone || 'ok') + '">' + this.esc(m.chipTexto) + '</span>' +
        '</div>' +
        '<p class="gh-metric__sub">' + this.esc(m.sub) + '</p>' +
        '<div class="gh-metric__spark">' + this.spark(m.serie, m.clave, m.sparkH) + '</div>' +
      '</div>' +
      '<button type="button" class="gh-metric__foot" data-gh-foot="' + this.esc(m.clave) + '">' +
        '<span data-gh-foot-text="' + this.esc(m.clave) + '">' + this.esc(m.pieTexto) + '</span>' +
        '<span class="gh-metric__foot__arrow" aria-hidden="true">&rarr;</span>' +
      '</button>' +
    '</article>';
  },

  // 📦1145 · El pie de una card puede ser un ANCLA de la misma pantalla (una
  // tabla, un tablero, un filtro): baja a esa seccion y la marca un instante,
  // para que se vea a donde llevo. La marca la quita este mismo temporizador.
  // Vive en el helper para que las tres vistas nuevas no traigan cada una
  // su copia (y para que la clase del modulo se cambie en un solo lugar).
  irA: function (container, sel) {
    if (!container || !sel) return;
    var el = container.querySelector(sel);
    if (!el) return;
    if (typeof el.scrollIntoView === 'function') {
      try { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
      catch (e) { el.scrollIntoView(); }
    }
    if (!el.classList || !el.classList.add) return;
    el.classList.add('gh-destacado');
    setTimeout(function () {
      if (el.classList && el.classList.remove) el.classList.remove('gh-destacado');
    }, 1400);
  },

  // 📦1142 · Pinta las cards en el container y cablea los pies. El `onFoot`
  // recibe la VISTA de la card: el que navega es el que sabe si esa vista es
  // de su modulo (el bus valida, no el helper).
  render: function (container, items, onFoot) {
    if (!container || !items) return;
    var self = this;
    container.innerHTML = items.map(function (m) { return self.htmlCard(m); }).join('');
    if (typeof onFoot !== 'function') return;
    container.querySelectorAll('.gh-metric__foot').forEach(function (btn) {
      var clave = btn.getAttribute('data-gh-foot');
      var item = null;
      for (var i = 0; i < items.length; i++) {
        if (items[i] && items[i].clave === clave) { item = items[i]; break; }
      }
      if (!item) return;
      btn.addEventListener('click', function () { onFoot(item.vista, item); });
    });
  }
};
