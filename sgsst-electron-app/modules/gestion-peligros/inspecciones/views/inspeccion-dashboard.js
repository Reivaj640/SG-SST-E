/* ============================================================
 * K+AIR · Vista Dashboard (Programa de Inspecciones)
 * Patrón A — Dashboard Operacional
 * Estructura: Header · KPI Strip · Tabla anual · Objetivo + Tipos
 * ============================================================ */
(function (global) {
  "use strict";

  var T = global.KairInspectionTypes;
  var tpl = global.KairTemplates;
  var api = global.KairAPI;

  /* 📦1201 · Cada tipo de inspeccion se pinta con los tokens del shell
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

  function Dashboard(root, ctx) {
    var store = global.KairStore.getState();
    var currentProgram = null;

    var wrap = tpl.el("div", { className: "kair-app", style: "height:100%;display:flex;flex-direction:column;min-height:0;" });
    wrap.appendChild(tpl.buildHeader({
      onBack: typeof ctx.backToModule === "function" ? ctx.backToModule : null,
      backTitle: "Volver a Gestión de Peligros",
      title: "Programa de Inspecciones SG-SST",
      subtitle: "Programación anual " + new Date().getFullYear() + " · Sistema de Gestión de Seguridad y Salud en el Trabajo",
      companyName: store.companyName,
      contextLabel: "SG-SST",
      actions: [
        { label: "Exportar Programa", variant: "secondary", icon: tpl.icon("file-down", 15), onClick: function () { exportProgram(); } },
        { label: "Nueva Inspección", variant: "primary", icon: tpl.icon("plus", 15), onClick: function () { ctx.go({ name: "hub" }); } }
      ],
      tabs: [
        { id: "hub", label: "Dashboard", onClick: function () { ctx.go({ name: "hub" }); } },
        { id: "dashboard", label: "Programa anual", active: true, onClick: function () { ctx.go({ name: "dashboard" }); } },
        { id: "historial", label: "Historial", onClick: function () { ctx.go({ name: "historial" }); } }
      ]
    }));

    var main = tpl.el("main", { className: "kair-main" });
    main.appendChild(tpl.loadingBlock("Cargando programa..."));
    wrap.appendChild(main);
    root.appendChild(wrap);

    loadProgram();

    function loadProgram() {
      api.getProgram(new Date().getFullYear(), store.companyId).then(function (res) {
        if (!res.success) {
          main.innerHTML = "";
          main.appendChild(tpl.buildCard("Error", tpl.el("div", { textContent: (res.error && res.error.message) || "Error", style: "color:var(--kair-danger);" })));
          return;
        }
        currentProgram = res.data.program;
        if (global.KairStore) global.KairStore.setProgram(currentProgram);
        renderProgram(currentProgram);
      }).catch(function (e) {
        main.innerHTML = "";
        main.appendChild(tpl.buildCard("Error", tpl.el("div", { textContent: e.message, style: "color:var(--kair-danger);" })));
      });
    }

    /* 📦1202 · El pie "Ver detalle" de cada tarjeta baja a la programacion
       anual (la tabla de detalle del dato) y la destaca un instante. */
    function initKpiFoots() {
      Array.prototype.slice.call(document.querySelectorAll(".kair-metric-foot[data-insp-foot]")).forEach(function (btn) {
        btn.addEventListener("click", function () {
          var target = document.getElementById("insp-programa");
          if (!target) return;
          if (target.scrollIntoView) target.scrollIntoView({ behavior: "smooth", block: "center" });
          target.classList.add("kmi-flash");
          setTimeout(function () { target.classList.remove("kmi-flash"); }, 1400);
        });
      });
    }

    function renderProgram(program) {
      currentProgram = program;
      main.innerHTML = "";

      var programmed = 0, completed = 0, inProgress = 0;
      var actividadesEnProceso = 0;
      program.activities.forEach(function (a) {
        T.MONTHS.forEach(function (m) {
          var v = a.monthlySchedule[m];
          if (v === "p" || v === "c") programmed++;
          if (v === "c") completed++;
          else if (v === "p") inProgress++;
        });
        /* 📦1200 · UNA tarjeta por lo que MIDE. "En Proceso" y "Sin Realizar"
           mostraban las dos los meses programados sin cerrar (pending =
           programados - completados es SIEMPRE igual a los meses 'p'): con
           los dos valores juntos el 18/18. Ahora cada tarjeta cuenta algo
           distinto y lo dice en su bajada. */
        if (T.estadoDeActividad(a.monthlySchedule) === "En Proceso") actividadesEnProceso++;
      });
      /* 📦1202 · El indicador es un ENTERO, como el del hero del hub: el
         mismo dato no puede verse como 66.7% en una pantalla y 67% en la
         de al lado. */
      var indicator = programmed > 0 ? Math.round((completed / programmed) * 100) : 0;

      /* 📦1202 · Las curvas de las cuatro tarjetas del programa: son
         series REALES del programa (los meses que se cumplieron, los que
         quedaron pendientes, el acumulado del indicador y el avance
         promedio de las actividades). Sin dato NO hay curva: se dibuja la
         linea de puntos, nunca un invento. */
      var sCumplidos = [], sPendientes = [], sAvance = [], sAcum = [];
      var acumC = 0, acumP = 0;
      T.MONTHS.forEach(function (mes, idx) {
        var c = 0, p = 0, suma = 0, n = 0;
        program.activities.forEach(function (a) {
          var sched = a.monthlySchedule || {};
          var v = sched[mes];
          if (v === "c") c++;
          else if (v === "p") p++;
          var hastaC = 0, hastaP = 0;
          for (var k = 0; k <= idx; k++) {
            var vv = sched[T.MONTHS[k]];
            if (vv === "c") hastaC++;
            else if (vv === "p") hastaP++;
          }
          if (hastaC + hastaP > 0) { suma += hastaC / (hastaC + hastaP); n++; }
        });
        sCumplidos.push(c);
        sPendientes.push(p);
        sAvance.push(n ? Math.round((suma / n) * 100) : 0);
        acumC += c; acumP += p;
        sAcum.push(acumC + acumP > 0 ? Math.round((acumC / (acumC + acumP)) * 100) : 0);
      });

      /* 📦1202 · Las mismas tarjetas del hub (dentro de card, con chip y pie). */
      main.appendChild(tpl.buildKpiStrip([
        {
          value: indicator + "%", label: "Indicador de Cumplimiento",
          subdata: completed + " de " + programmed + " programadas",
          badge: tpl.estadoDeAvance(indicator), badgeClass: tpl.tonoDeAvance(indicator),
          sparkId: "insp-p-ind-spark",
          foot: "programa", footLabel: "Ver la programacion anual"
        },
        {
          value: completed, label: "Meses Cumplidos",
          subdata: "Meses cerrados del programa",
          badge: "Cerrados", badgeClass: "",
          sparkId: "insp-p-cumplidos-spark",
          foot: "programa", footLabel: "Ver la programacion anual"
        },
        {
          value: inProgress, label: "Sin Realizar",
          subdata: "Meses programados sin cerrar",
          badge: "Requieren gestión", badgeClass: "kair-metric-badge--warning",
          sparkId: "insp-p-pendientes-spark",
          foot: "programa", footLabel: "Ver la programacion anual"
        },
        {
          value: actividadesEnProceso, label: "En Proceso",
          subdata: "Actividades con avance parcial",
          badge: "En curso", badgeClass: "kair-metric-badge--slate",
          sparkId: "insp-p-avance-spark",
          foot: "programa", footLabel: "Ver la programacion anual"
        }
      ]));
      initKpiFoots();

      /* 📦1202 · Las curvas del programa anual (las mismas del hub, con sus
         datos: cumplidos, pendientes, avance e indicador acumulado). */
      tpl.pintarCurva("insp-p-ind-spark", sAcum, "spk-insp-p-ind", 100);
      tpl.pintarCurva("insp-p-cumplidos-spark", sCumplidos, "spk-insp-p-cumplidos");
      tpl.pintarCurva("insp-p-pendientes-spark", sPendientes, "spk-insp-p-pendientes");
      tpl.pintarCurva("insp-p-avance-spark", sAvance, "spk-insp-p-avance", 100);

      var tableBlock = tpl.el("section", { className: "kair-block", id: "insp-programa" });
      tableBlock.appendChild(tpl.el("div", { className: "kair-block__head" }, [
        tpl.el("div", { className: "kair-block__chip" }, [tpl.icon("calendar-days", 15)]),
        tpl.el("div", { className: "kair-block__text" }, [
          tpl.el("div", { className: "kair-block__title", textContent: "Programación Anual de Inspecciones" })
        ]),
        tpl.el("div", { className: "kair-flex kair-gap-3 kair-text-xs kair-text-muted" }, [
          tpl.el("span", { className: "kair-flex kair-gap-2" }, [
            tpl.el("span", { className: "kair-month-cell kair-month-cell--p", style: "width:18px;height:18px;cursor:default;", textContent: "P" }),
            tpl.el("span", { textContent: "Programada" })
          ]),
          tpl.el("span", { className: "kair-flex kair-gap-2" }, [
            tpl.el("span", { className: "kair-month-cell kair-month-cell--c", style: "width:18px;height:18px;cursor:default;", textContent: "C" }),
            tpl.el("span", { textContent: "Cumplida" })
          ])
        ])
      ]));

      var tableWrap = tpl.el("div", { className: "kair-table-wrap", style: "max-height:520px;" });
      var table = tpl.el("table", { className: "kair-table kair-program-table" });
      table.appendChild(tpl.el("thead", {}, [tpl.el("tr", {}, [
        tpl.el("th", { textContent: "Actividad" }),
        tpl.el("th", { textContent: "Responsable" }),
        T.MONTHS.map(function (m) { return tpl.el("th", { "data-month": m, textContent: m }); }),
        tpl.el("th", { textContent: "%", style: "text-align:center;" }),
        tpl.el("th", { textContent: "Estado" })
      ].reduce(function (acc, el) { if (Array.isArray(el)) acc.push.apply(acc, el); else acc.push(el); return acc; }, []))]));

      var tbody = tpl.el("tbody");
      program.activities.forEach(function (a) {
        var pct = Math.round((a.percentage || 0) * 100);
        var tr = tpl.el("tr");

        var actCell = tpl.el("td");
        actCell.appendChild(tpl.el("div", { className: "activity-cell", textContent: a.activity }));
        var sub = (a.specificObjective || "").length > 80 ? a.specificObjective.slice(0, 80) + "..." : (a.specificObjective || "");
        actCell.appendChild(tpl.el("span", { className: "activity-cell__sub", textContent: sub }));
        tr.appendChild(actCell);

        tr.appendChild(tpl.el("td", {}, [tpl.el("span", { className: "kair-text-xs kair-text-muted", textContent: a.responsible })]));

        T.MONTHS.forEach(function (m) {
          var v = a.monthlySchedule[m] || "";
          var td = tpl.el("td", { "data-month": m });
          td.appendChild(tpl.el("button", {
            type: "button",
            "aria-label": "Toggle " + m,
            className: "kair-month-cell kair-month-cell--" + (v || "empty"),
            textContent: v === "p" ? "P" : v === "c" ? "C" : "",
            onclick: function () { toggleMonth(a, m); }
          }));
          tr.appendChild(td);
        });

        var pctColor = pct === 100 ? "var(--kair-success)" : pct > 0 ? "var(--kair-primary)" : "var(--kair-text-muted)";
        tr.appendChild(tpl.el("td", { style: "text-align:center;" }, [tpl.el("span", { style: "font-weight:600;color:" + pctColor + ";", textContent: pct + "%" })]));
        var statusTd = tpl.el("td");
        statusTd.appendChild(tpl.statusPill(a.status));
        tr.appendChild(statusTd);

        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      tableWrap.appendChild(table);

      var tablePanel = tpl.el("div", { className: "kair-block__panel" });
      tablePanel.appendChild(tableWrap);
      tableBlock.appendChild(tablePanel);
      main.appendChild(tableBlock);

      var grid = tpl.el("div", { className: "kair-grid", style: "grid-template-columns:1fr 2fr;" });

      var objBody = tpl.el("div", {}, [
        tpl.el("p", { style: "font-size:0.875rem;color:var(--kair-text);line-height:1.6;", textContent: program.generalObjective }),
        tpl.el("div", { style: "margin-top:16px;padding-top:16px;border-top:1px solid var(--kair-border);" }, [
          tpl.el("h3", { style: "font-size:0.85rem;font-weight:600;color:var(--kair-text);margin-bottom:8px;", textContent: "Objetivos Específicos" }),
          tpl.el("ul", { style: "list-style:disc;padding-left:18px;font-size:0.8125rem;color:var(--kair-text-muted);line-height:1.7;" }, [
            tpl.el("li", { textContent: "Identificar condiciones inseguras en los lugares de trabajo." }),
            tpl.el("li", { textContent: "Evaluar el cumplimiento normativo (Decreto 1072 de 2015)." }),
            tpl.el("li", { textContent: "Proponer mejoras con hallazgos y recomendaciones." }),
            tpl.el("li", { textContent: "Promover una cultura de prevención en SST." })
          ])
        ])
      ]);
      grid.appendChild(tpl.buildCard("Objetivo General", objBody, null, "target"));

      var typesBody = tpl.el("div", { className: "kair-grid kair-grid--2" });
      T.INSPECTION_TYPE_LIST.forEach(function (t) {
        var tok = tokensDe(t.type);
        var card = tpl.el("button", {
          type: "button",
          className: "kair-type-card",
          onclick: function () { ctx.go({ name: "nueva", inspectionType: t.type }); }
        }, [
          tpl.el("div", { className: "kair-flex kair-gap-3" }, [
            tpl.el("span", { className: "kair-type-icon", style: "width:36px;height:36px;background-color:" + tok.bg + ";color:" + tok.fg + ";" }, [iconFor(t.type, 18)]),
            tpl.el("div", { style: "flex:1;min-width:0;" }, [
              tpl.el("div", { className: "kair-flex kair-gap-2" }, [
                tpl.el("span", { style: "font-weight:600;font-size:0.9rem;color:var(--kair-text);", textContent: t.shortTitle }),
                tpl.el("span", { style: "font-size:0.65rem;font-weight:700;color:var(--kair-text-muted);background-color:var(--kair-muted-bg);padding:1px 6px;border-radius:4px;", textContent: t.code })
              ]),
              tpl.el("p", { style: "font-size:0.75rem;color:var(--kair-text-muted);margin-top:4px;line-height:1.4;", textContent: t.description })
            ])
          ])
        ]);
        typesBody.appendChild(card);
      });

      var typesHeaderExtra = tpl.el("button", {
        type: "button",
        className: "kair-btn kair-btn-ghost",
        onclick: function () { ctx.go({ name: "hub" }); }
      }, [
        document.createTextNode("Ver todas"),
        tpl.icon("chevron-right", 14)
      ]);
      grid.appendChild(tpl.buildCard("Tipos de Inspección", typesBody, typesHeaderExtra, "layout-grid"));
      main.appendChild(grid);

      tpl.refreshIcons();
    }

    function toggleMonth(activity, month) {
      if (!currentProgram) return;
      var current = activity.monthlySchedule[month] || "";
      var next = current === "" ? "p" : current === "p" ? "c" : "";
      var newSchedule = {};
      Object.keys(activity.monthlySchedule).forEach(function (k) { newSchedule[k] = activity.monthlySchedule[k]; });
      newSchedule[month] = next;

      var programmed = 0, completed = 0;
      T.MONTHS.forEach(function (m) {
        var v = newSchedule[m];
        if (v === "p" || v === "c") programmed++;
        if (v === "c") completed++;
      });
      var newPct = programmed === 0 ? 0 : Math.round((completed / programmed) * 100) / 100;
      var newStatus = "Sin Iniciar";
      var hasAny = programmed > 0;
      if (newPct >= 1 && completed > 0) newStatus = "Ejecutado";
      else if (hasAny) newStatus = "En Proceso";

      activity.monthlySchedule = newSchedule;
      activity.percentage = newPct;
      activity.status = newStatus;
      renderProgram(currentProgram);

      api.updateActivity(activity.id, { monthlySchedule: newSchedule }).then(function (res) {
        if (!res.success) tpl.toast("Error", "No se pudo guardar el cambio", "error");
        else console.log("[K+AIRSST][PROGRAM][ACTIVITY_UPDATE][SUCCESS] id=" + activity.id + " pct=" + newPct);
      }).catch(function (e) {
        tpl.toast("Error", e.message, "error");
      });
    }

    function exportProgram() {
      tpl.toast("Exportando", "Generando Excel del programa...", "info");
      api.exportProgram(new Date().getFullYear(), store.companyId).then(function (res) {
        if (!res.success) throw new Error(res.error && res.error.message);
        if (global.KairExport) global.KairExport.downloadBlob(res.data.blob, res.data.filename);
        tpl.toast("Éxito", "Programa exportado a Excel", "success");
      }).catch(function (e) {
        tpl.toast("Error", e.message, "error");
      });
    }

    tpl.refreshIcons();
  }

  function iconFor(type, size) {
    switch (type) {
      case "botiquin": return tpl.icon("clipboard-list", size);
      case "extintores": return tpl.icon("flame", size);
      case "instalaciones": return tpl.icon("building-2", size);
      case "equipos_emergencia": return tpl.icon("siren", size);
      default: return tpl.icon("layout-grid", size);
    }
  }

  global.KairViews = global.KairViews || {};
  global.KairViews.Dashboard = Dashboard;
})(typeof window !== "undefined" ? window : this);