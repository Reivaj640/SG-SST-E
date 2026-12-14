/* ============================================================
 * K+AIR · Inspecciones — Templates / Constructores DOM
 * Vanilla JS. Sin dependencias. Se expone en window.KairTemplates
 * Helpers: el(tag, attrs, children), icon, refreshIcons, toast,
 *          buildHeader, buildKpiStrip, statusPill, buildCard,
 *          emptyState, loadingBlock, formatDate.
 * ============================================================ */
(function (global) {
  "use strict";

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === "className") node.className = attrs[k];
        else if (k === "textContent") node.textContent = attrs[k];
        else if (k === "innerHTML") node.innerHTML = attrs[k];
        else if (k === "disabled" && attrs[k]) node.setAttribute("disabled", "disabled");
        else if (k === "selected" && attrs[k]) node.setAttribute("selected", "selected");
        else if (k === "checked" && attrs[k]) node.setAttribute("checked", "checked");
        else if (k.startsWith("on") && typeof attrs[k] === "function") {
          node.addEventListener(k.slice(2).toLowerCase(), attrs[k]);
        } else if (k === "dataset" && attrs.dataset) {
          Object.keys(attrs.dataset).forEach(function (d) { node.dataset[d] = attrs.dataset[d]; });
        } else if (k === "value" && tag === "textarea") {
          /* 📦1200 · En un <textarea> el atributo "value" NO pinta nada:
             el texto vive en el contenido del elemento. Con value, al
             editar una inspeccion las observaciones salian VACIAS (el
             dato estaba, pero invisible) y, si el consultor escribia
             encima, se pisaba lo que ya estaba. */
          node.value = attrs[k];
        } else if (attrs[k] != null && attrs[k] !== false) {
          node.setAttribute(k, attrs[k]);
        }
      });
    }
    if (children) {
      (Array.isArray(children) ? children : [children]).forEach(function (c) {
        if (c == null) return;
        if (typeof c === "string") node.appendChild(document.createTextNode(c));
        else node.appendChild(c);
      });
    }
    return node;
  }

  function icon(name, size) {
    var s = size || 16;
    return el("i", { "data-lucide": name, style: "width:" + s + "px;height:" + s + "px;display:inline-block;" });
  }

  function refreshIcons() {
    if (global.lucide && typeof global.lucide.createIcons === "function") {
      try { global.lucide.createIcons(); } catch (e) { /* ignore */ }
    }
  }

  function toast(title, msg, type) {
    var notifier = global.updateNotifier;
    if (notifier && typeof notifier.show === "function") {
      notifier.show({
        type: type || "info",
        title: String(title || ""),
        subtitle: msg ? String(msg) : "",
        autoClose: type === "error" ? 6000 : type === "warning" ? 4000 : 3500
      });
      return;
    }
    // 📦532 — Si en el futuro se quiere otro fallback de notificación,
    // agregar acá (ej: window.KAIRToast). Por ahora cae directo al toast
    // manual.
    var container = document.getElementById("kair-toasts");
    if (!container) return;
    var t = el("div", { className: "kair-toast kair-toast--" + (type || "info") }, [
      el("div", { className: "kair-toast__title", textContent: title }),
      msg ? el("div", { className: "kair-toast__msg", textContent: msg }) : null
    ]);
    container.appendChild(t);
    setTimeout(function () {
      t.style.transition = "opacity 200ms ease, transform 200ms ease";
      t.style.opacity = "0";
      t.style.transform = "translateX(20px)";
      setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 220);
    }, 3200);
  }

  /* 📦1201 · Botones: una sola familia, la del shared. El mapeo vive
     acá adentro para no tocar a los llamadores (siguen pasando "primary",
     "secondary", "ghost" o "danger"). */
  var BTN_VARIANT = {
    primary: "kair-btn-primary",
    secondary: "kair-btn-ghost",
    ghost: "kair-btn-ghost",
    danger: "kair-btn-danger"
  };

  /* 📦1201 · El header sigue la anatomía de los homes de referencia:
     chip + (migas + título + bajada) a la izquierda; píldora de estado,
     acciones y Volver a la derecha. */
  function buildHeader(opts) {
    opts = opts || {};

    var fragment = document.createDocumentFragment();

    var header = el("header", { className: "kmi-header no-print" });

    /* ── izquierda: icono + (migas + título + bajada) ── */
    var left = el("div", { className: "kmi-header__left" });
    left.appendChild(el("div", { className: "kmi-header__icon" }, [icon(opts.titleIcon || "clipboard-check", 22)]));

    var text = el("div", { className: "kmi-header__text" });

    var crumbs = el("nav", { className: "kmi-header__crumbs", "aria-label": "Miga de pan" });
    function addCrumb(label, onClick, current) {
      if (!label) return;
      if (crumbs.childNodes.length) {
        crumbs.appendChild(el("span", { className: "kmi-header__crumb-sep", "aria-hidden": "true" }, [document.createTextNode("›")]));
      }
      if (onClick && !current) {
        crumbs.appendChild(el("button", { type: "button", className: "kmi-header__crumb", onclick: onClick, textContent: label }));
      } else {
        crumbs.appendChild(el("span", { className: "kmi-header__crumb", "aria-current": current ? "page" : null, textContent: label }));
      }
    }

    addCrumb(opts.companyName || "Empresa");
    addCrumb(opts.parentLabel || "Gestión de Peligros", opts.onParentClick);
    if (opts.breadcrumb && opts.breadcrumb.length) {
      opts.breadcrumb.forEach(function (item, idx) {
        addCrumb(item.label, item.onClick, idx === opts.breadcrumb.length - 1);
      });
    } else {
      addCrumb(opts.activeLabel || "4.2.4 Inspecciones Sistemáticas", null, true);
    }
    text.appendChild(crumbs);
    text.appendChild(el("h1", { className: "kmi-header__title", textContent: opts.title || "Inspecciones" }));
    if (opts.subtitle) {
      text.appendChild(el("p", { className: "kmi-header__sub", textContent: opts.subtitle }));
    }
    left.appendChild(text);
    header.appendChild(left);

    /* ── derecha: píldora de sincronización + acciones + volver ── */
    var right = el("div", { className: "kmi-header__right" });
    var syncLabel = opts.statusLabel || "Sincronizado";
    var syncIcon = opts.statusIcon || "check-circle-2";
    var syncClass = opts.statusClass || "k-sync-synced";
    right.appendChild(el("span", { className: "kmi-header__pill k-sync-badge " + syncClass }, [icon(syncIcon, 13), document.createTextNode(syncLabel)]));

    /* 📦1200 · El header muestra hasta CUATRO acciones: el detalle
       define 4 (Eliminar, Archivar, Editar, Exportar PDF) y con el corte
       en 3 la principal (Exportar PDF) NUNCA se dibujaba. */
    var actions = el("div", { className: "kmi-header__actions" });
    (opts.actions || []).slice(0, 4).forEach(function (a) {
      var btn = el("button", {
        type: "button",
        className: "kair-btn " + (BTN_VARIANT[a.variant] || "kair-btn-primary") + " kmi-btn--sm",
        onclick: a.onClick,
        disabled: a.disabled || false
      });
      if (a.icon) btn.appendChild(a.icon);
      btn.appendChild(document.createTextNode(a.label));
      actions.appendChild(btn);
    });
    right.appendChild(actions);

    if (opts.onBack) {
      right.appendChild(el("button", {
        type: "button",
        className: "kmi-header__back",
        title: opts.backTitle || "Volver",
        "aria-label": "Volver",
        onclick: opts.onBack
      }, [icon("arrow-left", 14), document.createTextNode("Volver")]));
    }
    header.appendChild(right);
    fragment.appendChild(header);

    if (opts.tabs && opts.tabs.length) {
      var tabs = el("nav", { className: "kmi-tabs no-print", role: "tablist" });
      opts.tabs.forEach(function (t) {
        var tab = el("button", {
          type: "button",
          role: "tab",
          "aria-selected": t.active ? "true" : "false",
          className: "kmi-tabs__tab" + (t.active ? " kmi-tabs__tab--active" : ""),
          onclick: t.onClick
        }, [document.createTextNode(t.label)]);
        if (typeof t.badge === "number") {
          tab.appendChild(el("span", { className: "kmi-tabs__badge", textContent: String(t.badge) }));
        }
        tabs.appendChild(tab);
      });
      fragment.appendChild(tabs);
    }

    return fragment;
  }

  /* 📦1201 · Los tonos se pintan con tokens del shell: en el markup
     no hay ni un hex ni un rgba. */
  var TONE_STYLES = {
    primary: { bg: "var(--kair-blue-soft)", fg: "var(--kair-blue)" },
    success: { bg: "var(--kair-green-soft)", fg: "var(--kair-green-text)" },
    warning: { bg: "var(--kair-amber-soft)", fg: "var(--kair-amber-text)" },
    danger:  { bg: "var(--kair-red-soft)", fg: "var(--kair-red-text)" },
    info:    { bg: "var(--kair-soft)", fg: "var(--kair-muted)" }
  };

  /* 📦1202 · La tira de indicadores usa el diseño "card dentro de card" (el
     mismo de Capacitaciones 📦1119, Presupuesto 📦1117, Objetivos 📦1120 y el
     Panel de Control 📦1118): la EXTERNA lleva el tono suave y el pie
     "Ver detalle →"; la INTERNA (clara) lleva rótulo, valor + chip, bajada y
     la curva. Las clases viejas (kair-kpi-item__*) quedan como enganche: el
     test del 📦1200 las busca por nombre y ese test no se puede tocar. */
  function buildKpiStrip(items) {
    var strip = el("div", { className: "kmi-metric-strip" });
    items.forEach(function (item) {
      var card = el("article", {
        className: "kair-metric-card kair-metric-card--v2 kmi-metric" + (item.toneClass ? " " + item.toneClass : "")
      }, [
        el("div", { className: "kair-metric-inner" }, [
          el("span", { className: "kair-metric-head kair-kpi-item__label", textContent: item.label }),
          el("div", { className: "kair-metric-row" }, [
            el("div", { className: "kair-metric-value kair-kpi-item__value", id: item.id || null, textContent: String(item.value) }),
            item.badge ? el("span", {
              className: "kair-metric-badge" + (item.badgeClass ? " " + item.badgeClass : ""),
              id: item.badgeId || null,
              textContent: item.badge
            }) : null
          ]),
          item.subdata ? el("p", { className: "kair-metric-desc kair-kpi-item__subdata", id: item.subdataId || null, textContent: item.subdata }) : null,
          item.sparkId ? el("div", { className: "kair-spark", id: item.sparkId }) : null
        ]),
        item.foot ? el("button", {
          type: "button",
          className: "kair-metric-foot",
          "data-insp-foot": item.foot,
          "aria-label": item.footLabel || ("Ver detalle de " + item.label)
        }, [
          el("span", { textContent: "Ver detalle" }),
          el("span", { className: "kair-metric-foot__arrow", "aria-hidden": "true", textContent: "→" })
        ]) : null
      ]);
      strip.appendChild(card);
    });
    return strip;
  }

  /* 📦1202 · El estado de un avance (el chip de la tarjeta) y su tono. La
     regla es la misma en las dos pantallas: 70% o mas esta al dia, 40% o mas
     va en camino, y por debajo necesita impulso. */
  function estadoDeAvance(pct) {
    if (pct >= 100) return "Completo";
    if (pct >= 70) return "Al dia";
    if (pct >= 40) return "En camino";
    return "Requiere impulso";
  }

  function tonoDeAvance(pct) {
    if (pct >= 70) return "";
    if (pct >= 40) return "kair-metric-badge--warning";
    return "kair-metric-badge--danger";
  }

  /* 📦1202 · Curva SVG de las tarjetas (la misma del shell): el viewBox es
     fijo y el CSS pone width:100% + height:auto, asi que la curva llena el
     ancho sin deformar el punto final. Sin dato NO hay curva: se dibuja la
     linea de puntos, nunca un invento. El tope es fijo cuando la serie son
     porcentajes (si no, un 73% se leeria como 100% del alto). */
  function curvaSVG(vals, uid, tope) {
    var W = 200, H = 28, PADX = 8, PADY = 4;
    var baseY = H - PADY;
    var serie = (vals || []).map(function (v) { return Number(v) || 0; });
    var max = (tope !== undefined && tope !== null)
      ? tope
      : (serie.length ? Math.max.apply(null, serie) : 0);

    if (serie.length < 2 || max <= 0) {
      return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="kair-spark__svg" aria-hidden="true">'
        + '<line x1="0" y1="' + baseY + '" x2="' + W + '" y2="' + baseY + '" '
        + 'stroke="var(--kair-line)" stroke-width="1.5" stroke-dasharray="3 4" />'
        + '</svg>';
    }

    var paso = (W - PADX * 2) / (serie.length - 1);
    var pts = serie.map(function (v, i) {
      return { x: PADX + i * paso, y: baseY - (v / max) * (baseY - PADY) };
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

  function pintarCurva(id, vals, uid, tope) {
    var host = document.getElementById(id);
    if (!host) return;
    host.innerHTML = curvaSVG(vals, uid, tope);
  }
  var STATUS_CLASS = {
    "Sin Iniciar": "kair-status--sin-iniciar",
    "En Proceso": "kair-status--en-proceso",
    "Ejecutado": "kair-status--ejecutado",
    "Completada": "kair-status--completada",
    "Borrador": "kair-status--borrador",
    "Programada": "kair-status--programada",
    "Cumplida": "kair-status--cumplida",
    "Pendiente": "kair-status--pendiente",
    "Vencida": "kair-status--vencida"
  };

  function statusPill(status) {
    var cls = STATUS_CLASS[status] || "kair-status--sin-iniciar";
    return el("span", { className: "kair-status " + cls, textContent: status });
  }

  /* 📦1201 · El bloque con marco del shared: encabezado (chip + título)
     y panel. Si no hay título, el bloque es solo el panel. */
  function buildCard(title, bodyContent, headerExtra, iconName) {
    var block = el("div", { className: "kair-block" });
    if (title || headerExtra) {
      var head = el("div", { className: "kair-block__head" });
      if (iconName) {
        head.appendChild(el("div", { className: "kair-block__chip" }, [icon(iconName, 15)]));
      }
      var headText = el("div", { className: "kair-block__text" });
      if (title) {
        headText.appendChild(el("div", { className: "kair-block__title", textContent: title }));
      }
      head.appendChild(headText);
      if (headerExtra) head.appendChild(headerExtra);
      block.appendChild(head);
    }
    var panel = el("div", { className: "kair-block__panel" });
    if (Array.isArray(bodyContent)) {
      bodyContent.forEach(function (c) { if (c) panel.appendChild(c); });
    } else if (bodyContent) {
      panel.appendChild(bodyContent);
    }
    block.appendChild(panel);
    return block;
  }

  function emptyState(iconName, title, desc, actionBtn) {
    return el("div", { className: "kair-empty" }, [
      iconName ? el("div", {}, [icon(iconName, 32)]) : null,
      el("div", { className: "kair-empty__title", textContent: title }),
      desc ? el("div", { className: "kair-empty__desc", textContent: desc }) : null,
      actionBtn || null
    ]);
  }

  function loadingBlock(text) {
    return el("div", { className: "kair-loading" }, [
      el("span", { className: "kair-spinner" }),
      el("span", { textContent: text || "Cargando..." })
    ]);
  }

  function formatDate(d, opts) {
    try {
      var date = d;
      if (typeof d === "string") {
        /* Las fechas ISO sin hora ("2026-09-15") se parsean como UTC y en
           husos negativos (Colombia UTC-5) se muestran un día atrás.
           Se construye como fecha LOCAL para mostrar el día correcto. */
        var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d);
        date = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(d);
      }
      if (isNaN(date.getTime())) return String(d);
      if (opts && opts.short) {
        return date.toLocaleDateString("es-CO", { day: "2-digit", month: "short", year: "numeric" });
      }
      return date.toLocaleDateString("es-CO", { day: "2-digit", month: "2-digit", year: "numeric" });
    } catch (e) { return String(d); }
  }

  global.KairTemplates = {
    el: el,
    icon: icon,
    refreshIcons: refreshIcons,
    toast: toast,
    buildHeader: buildHeader,
    buildKpiStrip: buildKpiStrip,
    curvaSVG: curvaSVG,
    pintarCurva: pintarCurva,
    estadoDeAvance: estadoDeAvance,
    tonoDeAvance: tonoDeAvance,
    statusPill: statusPill,
    buildCard: buildCard,
    emptyState: emptyState,
    loadingBlock: loadingBlock,
    formatDate: formatDate
  };
})(typeof window !== "undefined" ? window : this);