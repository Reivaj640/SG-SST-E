/* ============================================================
 * K+AIR · Vista Hub (Dashboard de Inspecciones)
 * Patrón A — Submodule Home Premium (📦796)
 * Referencia: preview premium 2026-09-21 (header estándar v7 +
 * hero del programa con donut + 4 KPIs + formatos + recientes/avance)
 * Estructura: Header v7 con pestañas · Hero programa anual ·
 *             4 metric cards · Nueva inspección (formatos) ·
 *             Recientes + Avance del programa
 * ============================================================ */
(function (global) {
  "use strict";

  var T = global.KairInspectionTypes;
  var tpl = global.KairTemplates;
  var api = global.KairAPI;

  /* 📦1201 · Cada tipo de inspección se pinta con los tokens del shell
     (antes: hex de Bootstrap con el sufijo 1a). */
  var TYPE_TOKENS = {
    botiquin: { bg: "var(--kair-blue-soft)", fg: "var(--kair-blue)" },
    extintores: { bg: "var(--kair-red-soft)", fg: "var(--kair-red)" },
    instalaciones: { bg: "var(--kair-green-soft)", fg: "var(--kair-mint)" },
    equipos_emergencia: { bg: "var(--kair-amber-soft)", fg: "var(--kair-amber)" }
  };

  function tokensDe(type) {
    return TYPE_TOKENS[type] || { bg: "var(--kair-soft)", fg: "var(--kair-muted)" };
  }

  /* 📦1201 · Los tonos de las tarjetas del hub, tambien con tokens. */
  var METRIC_TONES = {
    blue:  { bg: "var(--kair-blue-soft)", fg: "var(--kair-blue)" },
    green: { bg: "var(--kair-green-soft)", fg: "var(--kair-green-text)" },
    amber: { bg: "var(--kair-amber-soft)", fg: "var(--kair-amber-text)" },
    rose:  { bg: "var(--kair-red-soft)", fg: "var(--kair-red-text)" }
  };

  function Hub(root, ctx) {
    var store = global.KairStore.getState();
    var currentYear = new Date().getFullYear();
    /* 📦1201 · El panel donde se dibuja el avance (lo arma buildAvanceCard). */
    var avanceHost = null;

    /* ── Layout principal (kair-app · flex chain) ── */
    var wrap = tpl.el("div", { className: "kair-app" });
    wrap.style.cssText = "height:100%;display:flex;flex-direction:column;min-height:0;";

    /* ── Header estándar premium v7 + pestañas ── */
    wrap.appendChild(tpl.buildHeader({
      title: "Inspecciones Sistemáticas",
      subtitle: "Centro de inspecciones a instalaciones, máquinas, equipos y elementos de emergencia.",
      companyName: store.companyName,
      titleIcon: "clipboard-check",
      onBack: typeof ctx.backToModule === "function" ? ctx.backToModule : null,
      backTitle: "Volver a Gestión de Peligros",
      actions: [
        {
          label: "Ver Historial",
          variant: "secondary",
          icon: tpl.icon("history", 15),
          onClick: function () { ctx.go({ name: "historial" }); }
        },
        {
          label: "Nueva Inspección",
          variant: "primary",
          icon: tpl.icon("plus", 15),
          onClick: function () {
            var target = document.getElementById("insp-formatos");
            if (target && target.scrollIntoView) target.scrollIntoView({ behavior: "smooth", block: "start" });
          }
        }
      ],
      tabs: [
        { id: "hub", label: "Dashboard", active: true, onClick: function () { ctx.go({ name: "hub" }); } },
        { id: "dashboard", label: "Programa anual", onClick: function () { ctx.go({ name: "dashboard" }); } },
        { id: "historial", label: "Historial", onClick: function () { ctx.go({ name: "historial" }); } }
      ]
    }));

    /* ── Main scrollable ── */
    var main = tpl.el("main", { className: "insp-hub-home" });
    main.style.cssText = "flex:1;min-height:0;overflow-y:auto;padding:1.25rem 1.5rem 1.5rem;box-sizing:border-box;";

    /* 📦1202 · 1. El hero del programa y las 4 metric cards van en la MISMA
       línea visual (como el home de Capacitaciones): el hero ocupa el doble
       de ancho y las cuatro cards quedan a su lado, en la misma fila. */
    var fila = tpl.el("div", { className: "kmi-metrics-row" });
    fila.appendChild(buildHeroCard());
    fila.appendChild(buildMetricStrip());
    main.appendChild(fila);
    initKpiFoots();

    /* 3. Nueva inspección (formatos oficiales) */
    main.appendChild(buildFormatos(ctx));

    /* 4. Recientes + Avance del programa */
    var bottom = tpl.el("div", { className: "kair-hub-bottom" });
    bottom.appendChild(buildRecientes(ctx));
    bottom.appendChild(buildAvanceCard());
    main.appendChild(bottom);

    wrap.appendChild(main);
    root.appendChild(wrap);

    /* ── Carga de datos ── */
    loadInspectionStats();
    loadProgramStats();

    /* ══════════════ Hero del programa anual (la anatomía del sistema) ══════════════ */
    function buildHeroCard() {
      var hero = tpl.el("article", { className: "kair-hero-card kmi-hero" });

      /* Arriba: eyebrow + titular + mensaje + acciones */
      var main = tpl.el("div", { className: "kmi-hero__main" }, [
        tpl.el("div", { className: "kair-hero-eyebrow", textContent: "PROGRAMA ANUAL DE INSPECCIONES · " + currentYear }),
        tpl.el("h2", { id: "insp-hero-title", textContent: "Cargando el programa..." }),
        tpl.el("p", { className: "kair-hero-msg", id: "insp-hero-desc", textContent: "—" }),
        tpl.el("div", { className: "kmi-hero__actions" }, [
          tpl.el("button", {
            type: "button",
            className: "kair-btn kair-btn-ghost kmi-btn--on-hero",
            onclick: function () { ctx.go({ name: "dashboard" }); }
          }, [tpl.icon("calendar-days", 15), document.createTextNode("Abrir programa")]),
          tpl.el("button", {
            type: "button",
            className: "kair-btn kair-btn-ghost kmi-btn--on-hero",
            onclick: function () { exportProgram(); }
          }, [tpl.icon("file-down", 15), document.createTextNode("Exportar XLSX")])
        ])
      ]);
      hero.appendChild(main);

      /* Pie: la barra de progreso y el score (a la derecha) */
      var foot = tpl.el("div", { className: "kmi-hero__foot" }, [
        tpl.el("div", { className: "kmi-hero__progress" }, [
          tpl.el("i", { id: "insp-hero-bar", style: "width:0%;" })
        ]),
        tpl.el("div", { className: "kair-hero-score kmi-hero__score" }, [
          tpl.el("span", { id: "insp-hero-pct", textContent: "—" }),
          tpl.el("span", { textContent: "CUMPLIMIENTO" })
        ])
      ]);
      hero.appendChild(foot);

      return hero;
    }

    /* 📦1202 · El titular del hero es el estado REAL del programa, con los
       numeros que lo sostienen (mismo criterio que el hero de Capacitaciones:
       "El plan necesita impulso: 17 de 19 actividades siguen pendientes"). */
    /* 📦1202 · Y va en UNA SOLA LINEA: en la fila el hero es angosto (dos de
       las seis columnas) y un titular de dos lineas mide 30 px mas de alto.
       Los numeros van compactos (32/44) y lo que el titular ya no dice se
       ve en las tarjetas de al lado (los meses programados y los cumplidos)
       y en el score del pie: el hero no repite lo que la fila ya muestra. */
    function mensajeDelPrograma(programmed, completed) {
      var pendientes = programmed - completed;
      if (!programmed) return "El programa todavía no tiene meses programados.";
      if (pendientes === 0) return "Programa completo · " + programmed + "/" + programmed + " meses cumplidos";
      if (!completed) return "Necesita impulso · " + pendientes + "/" + programmed + " meses pendientes";
      return "El programa avanza · " + completed + "/" + programmed + " meses cumplidos";
    }


    function buildMetricStrip() {
      return tpl.buildKpiStrip([
        {
          id: "insp-m-total", label: "Inspecciones totales", value: "—",
          badge: "Acumulado", badgeClass: "kair-metric-badge--slate", badgeId: "insp-m-total-chip",
          subdata: "Registros acumulados", subdataId: "insp-m-total-sub",
          sparkId: "insp-m-total-spark",
          foot: "historial", footLabel: "Ver el historial de inspecciones"
        },
        {
          id: "insp-m-month", label: "Realizadas este mes", value: "—",
          badge: "Sin registros", badgeClass: "kair-metric-badge--slate", badgeId: "insp-m-month-chip",
          subdata: "En " + monthName(), subdataId: "insp-m-month-sub",
          sparkId: "insp-m-month-spark",
          foot: "historial", footLabel: "Ver el historial de inspecciones"
        },
        {
          id: "insp-m-prog", label: "Meses programados", value: "—",
          badge: "— cumplidos", badgeClass: "kair-metric-badge--warning", badgeId: "insp-m-prog-chip",
          subdata: "Meses del programa anual", subdataId: "insp-m-prog-sub",
          sparkId: "insp-m-prog-spark",
          foot: "programa", footLabel: "Ver el programa anual"
        },
        {
          id: "insp-m-ind", label: "Indicador de cumplimiento", value: "—",
          badge: "Requiere impulso", badgeClass: "kair-metric-badge--danger", badgeId: "insp-m-ind-chip",
          subdata: "— actividades ejecutadas", subdataId: "insp-m-ind-sub",
          sparkId: "insp-m-ind-spark",
          foot: "programa", footLabel: "Ver el programa anual"
        }
      ]);
    }

    function monthName() {
      try {
        return new Date().toLocaleDateString("es-CO", { month: "long" });
      } catch (e) { return "el mes en curso"; }
    }

    /* ══════════════ Formatos de inspección ══════════════ */
    function buildFormatos(ctx) {
      var section = tpl.el("section", { className: "kair-block", id: "insp-formatos" });

      section.appendChild(tpl.el("div", { className: "kair-block__head" }, [
        tpl.el("div", { className: "kair-block__chip" }, [tpl.icon("clipboard-list", 15)]),
        tpl.el("div", { className: "kair-block__text" }, [
          tpl.el("div", { className: "kair-block__title", textContent: "Nueva inspecci\u00f3n" }),
          tpl.el("div", { className: "kair-block__sub", textContent: "Inicia un registro con formato oficial en un clic." })
        ])
      ]));

      var grid = tpl.el("div", { className: "kair-block__grid kair-module-grid kair-module-grid--formats" });
      T.INSPECTION_TYPE_LIST.forEach(function (t) {
        var tok = tokensDe(t.type);
        var card = tpl.el("button", {
          type: "button",
          className: "kair-module-card kair-module-card--format",
          onclick: function () { ctx.go({ name: "nueva", inspectionType: t.type }); }
        }, [
          tpl.el("div", {
            className: "kair-module-card__icon",
            style: "background-color:" + tok.bg + ";color:" + tok.fg + ";"
          }, [iconFor(t.type, 24)]),
          tpl.el("div", { className: "kair-module-card__body" }, [
            tpl.el("div", { className: "kair-module-card__head" }, [
              tpl.el("span", { className: "kair-module-card__code", textContent: t.code }),
              tpl.el("span", { className: "kair-module-card__rev", textContent: t.revision })
            ]),
            tpl.el("h3", { className: "kair-module-card__title", textContent: t.shortTitle }),
            tpl.el("p", { className: "kair-module-card__desc", textContent: t.description })
          ]),
          tpl.el("div", { className: "kair-module-card__start" }, [
            document.createTextNode("Comenzar"),
            tpl.icon("arrow-right", 16)
          ])
        ]);
        grid.appendChild(card);
      });

      var panel = tpl.el("div", { className: "kair-block__panel" });
      panel.appendChild(grid);
      section.appendChild(panel);
      return section;
    }

    /* ═══════════════ Recientes ═══════════════ */
    function buildRecientes(ctx) {
      var section = tpl.el("section", { className: "kair-block" });

      section.appendChild(tpl.el("div", { className: "kair-block__head" }, [
        tpl.el("div", { className: "kair-block__chip" }, [tpl.icon("history", 15)]),
        tpl.el("div", { className: "kair-block__text" }, [
          tpl.el("div", { className: "kair-block__title", textContent: "Registros recientes" })
        ]),
        tpl.el("button", {
          type: "button",
          className: "kair-btn kair-btn-ghost",
          onclick: function () { ctx.go({ name: "historial" }); }
        }, [
          document.createTextNode("Ver historial"),
          tpl.icon("arrow-right", 14)
        ])
      ]));

      var panel = tpl.el("div", { className: "kair-block__panel" });
      panel.appendChild(tpl.loadingBlock("Cargando..."));
      section.appendChild(panel);

      loadInto(panel);
      return section;

      function loadInto(target) {
        api.listInspections({ companyId: store.companyId, companyName: store.companyName }).then(function (res) {
          if (!res.success) throw new Error(res.error && res.error.message);
          var list = (res.data.inspections || []).slice(0, 5);
          target.innerHTML = "";
          if (list.length === 0) {
            target.appendChild(tpl.emptyState("file-text", "Sin inspecciones registradas", "Cuando realice su primera inspección aparecerá aquí para acceso rápido."));
            tpl.refreshIcons();
            return;
          }
          var wrap = tpl.el("div", { className: "kair-table-wrap" });
          var table = tpl.el("table", { className: "kair-table" });
          table.appendChild(tpl.el("thead", {}, [tpl.el("tr", {}, [
            tpl.el("th", { textContent: "Tipo", style: "width:22%;" }),
            tpl.el("th", { textContent: "Fecha", style: "width:12%;" }),
            tpl.el("th", { textContent: "Realizada por", style: "width:18%;" }),
            tpl.el("th", { textContent: "Sede / Sitio", style: "width:16%;" }),
            tpl.el("th", { textContent: "Estado", style: "width:14%;" }),
            tpl.el("th", { textContent: "Acciones", style: "width:18%;text-align:right;" })
          ])]));
          var tbody = tpl.el("tbody");
          list.forEach(function (r) {
            var meta = T.INSPECTION_TYPES[r.type];
            var tok = tokensDe(r.type);
            var tr = tpl.el("tr");
            var tdTipo = tpl.el("td");
            tdTipo.appendChild(tpl.el("div", { className: "kair-flex kair-gap-2" }, [
              tpl.el("span", {
                className: "kair-type-icon",
                style: "width:28px;height:28px;background-color:" + tok.bg + ";color:" + tok.fg + ";"
              }, [iconFor(r.type, 16)]),
              tpl.el("div", {}, [
                tpl.el("div", { className: "kair-text-sm", textContent: (meta && meta.shortTitle) || r.title }),
                tpl.el("div", { className: "kair-text-xs kair-text-muted", textContent: r.code })
              ])
            ]));
            tr.appendChild(tdTipo);
            tr.appendChild(tpl.el("td", {}, [tpl.el("span", { className: "kair-text-xs kair-text-muted", textContent: tpl.formatDate(r.date, { short: true }) })]));
            tr.appendChild(tpl.el("td", {}, [tpl.el("span", { className: "kair-text-sm", textContent: r.performedBy })]));
            tr.appendChild(tpl.el("td", {}, [tpl.el("span", { className: "kair-text-xs kair-text-muted", textContent: r.site || "—" })]));
            tr.appendChild(tpl.el("td", {}, [tpl.statusPill(r.status)]));
            var tdAct = tpl.el("td", { style: "text-align:right;" });
            tdAct.appendChild(tpl.el("button", {
              type: "button",
              className: "kair-btn kair-btn-ghost kmi-btn--sm",
              onclick: function () { ctx.go({ name: "detalle", inspectionId: r.id }); }
            }, [tpl.icon("eye", 14), tpl.el("span", { textContent: "Ver detalle" })]));
            tr.appendChild(tdAct);
            tbody.appendChild(tr);
          });
          table.appendChild(tbody);
          wrap.appendChild(table);
          target.appendChild(wrap);
          tpl.refreshIcons();
        }).catch(function (e) {
          target.innerHTML = "";
          target.appendChild(tpl.el("div", { style: "padding:24px;color:var(--kair-danger);", textContent: e.message }));
        });
      }
    }

    /* ═══════════════ Avance del programa ═══════════════ */
    function buildAvanceCard() {
      var section = tpl.el("section", { className: "kair-block" });

      section.appendChild(tpl.el("div", { className: "kair-block__head" }, [
        tpl.el("div", { className: "kair-block__chip" }, [tpl.icon("calendar-days", 15)]),
        tpl.el("div", { className: "kair-block__text" }, [
          tpl.el("div", { className: "kair-block__title", textContent: "Avance del programa" })
        ]),
        tpl.el("button", {
          type: "button",
          className: "kair-btn kair-btn-ghost",
          onclick: function () { ctx.go({ name: "dashboard" }); }
        }, [
          document.createTextNode("Ver programa"),
          tpl.icon("arrow-right", 14)
        ])
      ]));

      var panel = tpl.el("div", { className: "kair-block__panel" });
      panel.appendChild(tpl.loadingBlock("Cargando programa..."));
      section.appendChild(panel);
      avanceHost = panel;
      return section;
    }

    function renderAvance(program) {
      var host = avanceHost;
      if (!host) return;
      host.innerHTML = "";
      var activities = (program && program.activities) || [];
      if (!activities.length) {
        host.appendChild(tpl.el("div", { className: "kair-chart-empty", textContent: "Sin actividades en el programa." }));
        return;
      }
      activities.forEach(function (a) {
        var pct = Math.round((a.percentage || 0) * 100);
        var row = tpl.el("div", { className: "kair-avance-row" }, [
          tpl.el("div", { className: "kair-avance-row__top" }, [
            tpl.el("span", { className: "kair-avance-row__name", textContent: a.activity }),
            tpl.el("span", { className: "kair-avance-row__pct", textContent: pct + "%" })
          ]),
          tpl.el("div", { className: "kair-avance-row__track" }, [
            tpl.el("div", {
              className: "kair-avance-row__fill" + (pct === 100 ? " is-full" : ""),
              style: "width:" + pct + "%;"
            })
          ])
        ]);
        host.appendChild(row);
      });
    }

    /* ══════════════ Stats de inspecciones ══════════════ */
    function loadInspectionStats() {
      api.listInspections({ companyId: store.companyId, companyName: store.companyName }).then(function (res) {
        if (!res.success) throw new Error(res.error && res.error.message);
        var inspections = res.data.inspections || [];

        /* 📦1200 · El contador del mes compara AÑO y MES en hora local:
           con la fecha UTC la inspeccion del dia 1 no contaba (quedaba
           el dia anterior) y una fecha de un mes futuro si. */
        var now = new Date();
        var yNow = now.getFullYear();
        var mNow = now.getMonth();

        var totalMonth = inspections.filter(function (i) {
          var p = String(i.date || "").match(/^(\d{4})-(\d{2})/);
          if (!p) return false;
          return parseInt(p[1], 10) === yNow && (parseInt(p[2], 10) - 1) === mNow;
        }).length;

        var totalEl = document.getElementById("insp-m-total");
        if (totalEl) totalEl.textContent = String(inspections.length);
        var monthEl = document.getElementById("insp-m-month");
        if (monthEl) monthEl.textContent = String(totalMonth);

        /* 📦1202 · El chip de "Realizadas este mes": si no hay registros, lo
           dice (un 0 con chip "Sin registros" se lee distinto de un 0 con
           "Registradas"). */
        var monthChip = document.getElementById("insp-m-month-chip");
        if (monthChip) {
          monthChip.textContent = totalMonth > 0 ? "Registradas" : "Sin registros";
          monthChip.className = totalMonth > 0
            ? "kair-metric-badge"
            : "kair-metric-badge kair-metric-badge--slate";
        }

        /* 📦1202 · Las curvas de las dos tarjetas de inspecciones: el reparto
           por mes y el acumulado. La ventana va de enero al mes en curso (un
           mes sin inspecciones es un 0 real; los meses que todavia no llegan
           no son un dato y no se dibujan). */
        var porMes = [], acumulado = [], acum = 0;
        for (var mi = 0; mi <= mNow; mi++) {
          var n = 0;
          inspections.forEach(function (i) {
            var p = String(i.date || "").match(/^(\d{4})-(\d{2})/);
            if (!p) return;
            if (parseInt(p[1], 10) === yNow && (parseInt(p[2], 10) - 1) === mi) n++;
          });
          porMes.push(n);
          acum += n;
          acumulado.push(acum);
        }
        tpl.pintarCurva("insp-m-total-spark", inspections.length ? porMes : [], "spk-insp-mes");
        tpl.pintarCurva("insp-m-month-spark", inspections.length ? acumulado : [], "spk-insp-acum");
      }).catch(function (e) {
        console.error("[insp-hub] loadInspectionStats error:", e);
      });
    }

    /* ══════════════ Stats del programa ══════════════ */
    function loadProgramStats() {
      api.getProgram(currentYear, store.companyId).then(function (res) {
        if (!res.success) throw new Error(res.error && res.error.message);
        var program = res.data.program;
        if (global.KairStore) global.KairStore.setProgram(program);

        var programmed = 0, completed = 0, executedActivities = 0;
        var activities = (program && program.activities) || [];
        activities.forEach(function (a) {
          T.MONTHS.forEach(function (m) {
            var v = a.monthlySchedule[m];
            if (v === "p" || v === "c") programmed++;
            if (v === "c") completed++;
          });
          if ((a.percentage || 0) >= 1) executedActivities++;
        });
        var indicator = programmed > 0 ? Math.round((completed / programmed) * 100) : 0;

        /* 📦1202 · El hero: el titular es el estado real del programa, el
           mensaje es el objetivo general y el pie lleva la barra y el score. */
        var titleEl = document.getElementById("insp-hero-title");
        if (titleEl) titleEl.textContent = mensajeDelPrograma(programmed, completed);
        var descEl = document.getElementById("insp-hero-desc");
        if (descEl) {
          descEl.textContent = (program && program.generalObjective)
            ? program.generalObjective
            : "Sin objetivo general registrado para el programa de " + currentYear + ".";
        }
        var barEl = document.getElementById("insp-hero-bar");
        if (barEl) barEl.style.width = Math.max(0, Math.min(100, indicator)) + "%";
        var pctEl = document.getElementById("insp-hero-pct");
        if (pctEl) pctEl.textContent = indicator + "%";

        /* KPIs */
        var progVal = document.getElementById("insp-m-prog");
        if (progVal) progVal.textContent = String(programmed);
        var progSub = document.getElementById("insp-m-prog-sub");
        if (progSub) progSub.textContent = "Meses del programa anual";
        var progChip = document.getElementById("insp-m-prog-chip");
        if (progChip) {
          progChip.textContent = completed + " cumplidos";
          progChip.className = "kair-metric-badge " + tpl.tonoDeAvance(indicator);
        }
        var indVal = document.getElementById("insp-m-ind");
        if (indVal) indVal.textContent = indicator + "%";
        var indSub = document.getElementById("insp-m-ind-sub");
        if (indSub) indSub.textContent = executedActivities + "/" + activities.length + " actividades ejecutadas";
        var indChip = document.getElementById("insp-m-ind-chip");
        if (indChip) {
          indChip.textContent = tpl.estadoDeAvance(indicator);
          indChip.className = "kair-metric-badge " + tpl.tonoDeAvance(indicator);
        }

        /* 📦1202 · Las curvas del programa: el % de meses cumplidos por mes y
           el acumulado (que termina en el mismo % que la tarjeta). */
        var porMes = [], acumulado = [], acumP = 0, acumC = 0;
        T.MONTHS.forEach(function (mes) {
          var p = 0, c = 0;
          activities.forEach(function (a) {
            var v = a.monthlySchedule ? a.monthlySchedule[mes] : null;
            if (v === "p" || v === "c") p++;
            if (v === "c") c++;
          });
          porMes.push(p > 0 ? Math.round((c / p) * 100) : 0);
          acumP += p; acumC += c;
          acumulado.push(acumP > 0 ? Math.round((acumC / acumP) * 100) : 0);
        });
        tpl.pintarCurva("insp-m-prog-spark", porMes, "spk-insp-prog-mes", 100);
        tpl.pintarCurva("insp-m-ind-spark", acumulado, "spk-insp-prog-acum", 100);

        /* Avance */
        renderAvance(program);
      }).catch(function (e) {
        console.error("[insp-hub] loadProgramStats error:", e);
        renderAvance(null);
      });
    }

    function initKpiFoots() {
      Array.prototype.slice.call(document.querySelectorAll(".kair-metric-foot[data-insp-foot]")).forEach(function (btn) {
        btn.addEventListener("click", function () {
          var destino = btn.getAttribute("data-insp-foot");
          if (destino === "historial") { ctx.go({ name: "historial" }); return; }
          if (destino === "programa") { ctx.go({ name: "dashboard" }); return; }
        });
      });
    }

    function exportProgram() {
      tpl.toast("Exportando", "Generando Excel del programa...", "info");
      api.exportProgram(currentYear, store.companyId).then(function (res) {
        if (!res.success) throw new Error(res.error && res.error.message);
        if (global.KairExport) global.KairExport.downloadBlob(res.data.blob, res.data.filename);
        tpl.toast("Éxito", "Programa exportado a Excel", "success");
      }).catch(function (e) {
        tpl.toast("Error", e.message, "error");
      });
    }

    function iconFor(type, size) {
      switch (type) {
        case "botiquin": return tpl.icon("clipboard-list", size);
        case "extintores": return tpl.icon("flame", size);
        case "instalaciones": return tpl.icon("building-2", size);
        case "equipos_emergencia": return tpl.icon("siren", size);
        default: return tpl.icon("file-text", size);
      }
    }

    tpl.refreshIcons();
  }

  global.KairViews = global.KairViews || {};
  global.KairViews.Hub = Hub;
})(typeof window !== "undefined" ? window : this);
