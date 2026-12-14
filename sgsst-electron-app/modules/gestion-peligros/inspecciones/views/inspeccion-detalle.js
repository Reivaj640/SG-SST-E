/* ============================================================
 * K+AIR · Vista Detalle (read-only de una inspección)
 * Muestra la info + resultado por tipo + acciones (PDF/XLSX/eliminar)
 * ============================================================ */
(function (global) {
  "use strict";

  var T = global.KairInspectionTypes;
  var tpl = global.KairTemplates;
  var api = global.KairAPI;

  function Detalle(root, ctx) {
    var store = global.KairStore.getState();

    var wrap = tpl.el("div", { className: "kair-app", style: "height:100%;display:flex;flex-direction:column;min-height:0;" });

    var main = tpl.el("main", { className: "kair-main", style: "max-width:1400px;" });
    main.appendChild(tpl.loadingBlock("Cargando..."));
    wrap.appendChild(main);
    root.appendChild(wrap);

    api.getInspection(ctx.inspectionId).then(function (res) {
      if (!res.success) {
        main.innerHTML = "";
        main.appendChild(tpl.buildCard("Error", tpl.el("div", { style: "color:var(--kair-danger);", textContent: (res.error && res.error.message) || "Inspección no encontrada" })));
        return;
      }
      renderDetalle(res.data.inspection);
    }).catch(function (e) {
      main.innerHTML = "";
      main.appendChild(tpl.buildCard("Error", tpl.el("div", { style: "color:var(--kair-danger);", textContent: e.message })));
    });

    function renderDetalle(insp) {
      var meta = T.INSPECTION_TYPES[insp.type];
      main.innerHTML = "";

      wrap.insertBefore(buildHeader(insp, meta), main);

      // Header info
      var metaGrid = tpl.el("div", { className: "kair-detail-meta" }, [
        metaEl("Fecha", tpl.formatDate(insp.date)),
        metaEl("Realizada por", insp.performedBy + (insp.role ? "" : ""), insp.role || null),
        insp.site ? metaEl("Sede", insp.site) : null,
        metaEl("Empresa", insp.companyName)
      ]);
      main.appendChild(tpl.buildCard(null, tpl.el("div", { className: "kair-format-banner" }, [
        tpl.el("div", {}, [
          tpl.el("div", { className: "kair-format-banner__meta" }, [
            tpl.el("span", { className: "kair-format-banner__code", textContent: meta.code }),
            tpl.el("span", { className: "kair-format-banner__rev", textContent: meta.revision }),
            tpl.statusPill(insp.status)
          ]),
          tpl.el("h2", { className: "kair-format-banner__title", textContent: meta.title })
        ]),
        metaGrid
      ])));

      // Type-specific read-only content
      main.appendChild(buildContent(insp));

      // Observations
      if (insp.observations) {
        main.appendChild(bloque("Observaciones Generales", tpl.el("p", {
          style: "font-size:0.875rem;color:var(--kair-text);line-height:1.6;margin:0;", textContent: insp.observations
        }), "message-square"));
      }
      tpl.refreshIcons();
    }

    function metaEl(label, value, sub) {
      return tpl.el("div", {}, [
        tpl.el("div", { className: "kair-detail-meta__label", textContent: label }),
        tpl.el("div", { className: "kair-detail-meta__value", textContent: value || "—" }),
        sub ? tpl.el("div", { style: "color:var(--kair-text-muted);font-size:0.72rem;", textContent: sub }) : null
      ]);
    }

    /* ── 📦 1201 · BLOQUE CON MARCO ────────────────────────────────────────
       El patron del shared: el encabezado (chip + titulo, con la
       accion a la derecha) va FUERA y el panel (la caja de la seccion)
       va DENTRO. La caja ya no es .kair-card. */
    function bloque(titulo, contenido, iconName, accion) {
      var head = tpl.el("div", { className: "kair-block__head" }, [
        tpl.el("div", { className: "kair-block__chip" }, [tpl.icon(iconName, 16)]),
        tpl.el("div", { className: "kair-block__text" }, [
          tpl.el("div", { className: "kair-block__title", textContent: titulo })
        ])
      ]);
      if (accion) head.appendChild(accion);
      return tpl.el("section", { className: "kair-block" }, [
        head,
        tpl.el("div", { className: "kair-block__panel" }, [contenido])
      ]);
    }

    /* La accion del bloque: la familia de botones del shared (la misma
       de los botones de las secciones y del encabezado). */
    function botonExportarExcel() {
      return tpl.el("button", {
        type: "button", className: "kair-btn kair-btn-ghost kmi-btn--sm", style: "margin-left:auto;",
        onclick: function () { exportOne(inspId(), "xlsx"); }
      }, [tpl.icon("file-down", 14), tpl.el("span", { textContent: "Exportar Excel" })]);
    }

    function buildHeader(insp, meta) {
      return tpl.buildHeader({
        onBack: function () { ctx.go({ name: "historial" }); },
        breadcrumb: [
          { label: "Historial", onClick: function () { ctx.go({ name: "historial" }); } },
          { label: meta.shortTitle }
        ],
        title: meta.shortTitle + " · " + tpl.formatDate(insp.date),
        subtitle: meta.code + " · " + meta.title,
        companyName: store.companyName, contextLabel: "SG-SST",
        actions: [
          { label: "Eliminar", variant: "danger", icon: tpl.icon("trash-2", 15), onClick: function () { del(insp.id); } },
          { label: "Archivar en carpeta", variant: "secondary", icon: tpl.icon("archive", 15), onClick: function () { archivar(insp); } },
          { label: "Editar", variant: "secondary", icon: tpl.icon("pencil", 15), onClick: function () { ctx.go({ name: "editar", inspectionType: insp.type, inspectionId: insp.id }); } },
          { label: "Exportar PDF", variant: "primary", icon: tpl.icon("file-down", 15), onClick: function () { exportOne(insp.id, "pdf"); } }
        ]
      });
    }

    function buildContent(insp) {
      var data = insp.data || {};
      if (insp.type === "botiquin") return buildBotiquin(data);
      if (insp.type === "extintores") return buildExtintores(data);
      if (insp.type === "instalaciones") return buildInstalaciones(data);
      if (insp.type === "equipos_emergencia") return buildEmergencia(data);
      return tpl.buildCard("Datos", tpl.el("div", { textContent: "Sin datos" }));
    }

    function buildBotiquin(data) {
      var tableWrap = tpl.el("div", { className: "kair-table-wrap" });
      var table = tpl.el("table", { className: "kair-table" });
      table.appendChild(tpl.el("thead", {}, [tpl.el("tr", {}, [
        tpl.el("th", { textContent: "Item", style: "width:12%;" }),
        tpl.el("th", { textContent: "Elementos", style: "width:30%;" }),
        tpl.el("th", { textContent: "Cantidad", style: "width:14%;" }),
        tpl.el("th", { textContent: "Vencimiento", style: "width:20%;" }),
        tpl.el("th", { textContent: "Estado / Observación", style: "width:24%;" })
      ])]));
      var tbody = tpl.el("tbody");
      (data.items || []).forEach(function (it) {
        tbody.appendChild(tpl.el("tr", {}, [
          tpl.el("td", { textContent: it.item || "" }),
          tpl.el("td", { style: "font-weight:500;", textContent: it.elemento || "" }),
          tpl.el("td", { textContent: it.cantidad || "—" }),
          tpl.el("td", { textContent: it.fechaVencimiento ? tpl.formatDate(it.fechaVencimiento) : "—" }),
          tpl.el("td", { textContent: it.estado || "—" })
        ]));
      });
      if ((data.checks || []).length > 0) {
        tbody.appendChild(tpl.el("tr", {}, [tpl.el("td", { colSpan: 5, className: "kair-table__categoria", textContent: "Verificaciones Generales" })]));
        (data.checks || []).forEach(function (c) {
          tbody.appendChild(tpl.el("tr", {}, [
            tpl.el("td", { colSpan: 4, textContent: c.label }),
            tpl.el("td", {}, [tpl.statusPill(c.value || "Pendiente")])
          ]));
        });
      }
      if (data.observaciones) {
        tbody.appendChild(tpl.el("tr", {}, [tpl.el("td", { colSpan: 5, className: "kair-table-note", innerHTML: "<strong>Observaciones del botiquín:</strong> " + escapeHtml(data.observaciones) })]));
      }
      table.appendChild(tbody);
      tableWrap.appendChild(table);
      return bloque("Resultado de la Inspección", tableWrap, "clipboard-list", botonExportarExcel());
    }

    function buildExtintores(data) {
      var headers = [
        { label: "Ubicación", width: "12%" },
        { label: "# Extintor", width: "9%" },
        { label: "Tipo", width: "7%" },
        { label: "Capacidad", width: "8%" },
        { label: "F. Recarga", width: "10%" },
        { label: "F. Vencimiento", width: "10%" },
        { label: "Presión", width: "7%" },
        { label: "Estado Cilindro", width: "10%" },
        { label: "Pasador", width: "6%" },
        { label: "Anillo", width: "6%" },
        { label: "Base", width: "6%" },
        { label: "Observaciones", width: "9%" }
      ];
      var tableWrap = tpl.el("div", { className: "kair-table-wrap" });
      /* Tabla ancha: min-width propio (el wrap la desliza). El !important
         gana al min-width:0 del patron blindado del shared. */
      var table = tpl.el("table", { className: "kair-table", style: "min-width:1180px !important;" });
      table.appendChild(tpl.el("thead", {}, [tpl.el("tr", {}, headers.map(function (h) { return tpl.el("th", { textContent: h.label, style: "width:" + h.width + ";" }); }))]));
      var tbody = tpl.el("tbody");
      (data.rows || []).forEach(function (r) {
        tbody.appendChild(tpl.el("tr", {}, [
          r.ubicacion || "—", r.numero || "—", r.tipo || "—", r.capacidad || "—",
          r.fechaRecarga ? tpl.formatDate(r.fechaRecarga) : "—",
          r.fechaVencimiento ? tpl.formatDate(r.fechaVencimiento) : "—",
          r.presion || "—", r.estadoCilindro || "—",
          r.pasador || "—", r.anillo || "—", r.base || "—", r.observaciones || "—"
        ].map(function (v) {
          return typeof v === "string" ? tpl.el("td", { textContent: v }) : v;
        })));
      });
      table.appendChild(tbody);
      tableWrap.appendChild(table);
      return bloque("Resultado de la Inspección", tableWrap, "clipboard-list", botonExportarExcel());
    }

    function buildInstalaciones(data) {
      var tableWrap = tpl.el("div", { className: "kair-table-wrap" });
      /* Tabla ancha: min-width propio (el wrap la desliza). El !important
         gana al min-width:0 del patron blindado del shared. */
      var table = tpl.el("table", { className: "kair-table", style: "min-width:1200px !important;" });
      table.appendChild(tpl.el("thead", {}, [tpl.el("tr", {}, [
        tpl.el("th", { textContent: "Item Revisión", style: "width:26%;" }),
        tpl.el("th", { textContent: "SI", style: "width:6%;text-align:center;" }),
        tpl.el("th", { textContent: "NO", style: "width:6%;text-align:center;" }),
        tpl.el("th", { textContent: "N/A", style: "width:6%;text-align:center;" }),
        tpl.el("th", { textContent: "Observaciones", style: "width:18%;" }),
        tpl.el("th", { textContent: "Compromisos", style: "width:16%;" }),
        tpl.el("th", { textContent: "Responsable", style: "width:11%;" }),
        tpl.el("th", { textContent: "Seguimiento", style: "width:11%;" })
      ])]));
      var tbody = tpl.el("tbody");
      var currentCat = "";
      (data.items || []).forEach(function (it) {
        if (it.categoria !== currentCat) {
          currentCat = it.categoria;
          tbody.appendChild(tpl.el("tr", {}, [tpl.el("td", { colSpan: 8, className: "kair-table__categoria", textContent: currentCat })]));
        }
        tbody.appendChild(tpl.el("tr", {}, [
          tpl.el("td", { style: "font-size:0.8rem;", textContent: it.item }),
          tpl.el("td", { style: "text-align:center;", textContent: it.respuesta === "SI" ? "X" : "" }),
          tpl.el("td", { style: "text-align:center;", textContent: it.respuesta === "NO" ? "X" : "" }),
          tpl.el("td", { style: "text-align:center;", textContent: it.respuesta === "N/A" ? "X" : "" }),
          tpl.el("td", { textContent: it.observaciones || "—" }),
          tpl.el("td", { textContent: it.compromisos || "—" }),
          tpl.el("td", { textContent: it.responsable || "—" }),
          tpl.el("td", { textContent: it.seguimiento || "—" })
        ]));
      });
      tbody.appendChild(tpl.el("tr", {}, [tpl.el("td", { colSpan: 8, className: "kair-table-note", style: "padding-top:16px;", innerHTML: "<div style=\"display:flex;gap:24px;flex-wrap:wrap;\"><div><strong>Inspeccionado por:</strong> " + escapeHtml(data.inspeccionadoPor || "—") + "</div><div><strong>Cargo:</strong> " + escapeHtml(data.cargo || "—") + "</div></div>" })]));
      table.appendChild(tbody);
      tableWrap.appendChild(table);
      return bloque("Resultado de la Inspección", tableWrap, "clipboard-list", botonExportarExcel());
    }

    function buildEmergencia(data) {
      var tableWrap = tpl.el("div", { className: "kair-table-wrap" });
      /* Tabla ancha: min-width propio (el wrap la desliza). El !important
         gana al min-width:0 del patron blindado del shared. */
      var table = tpl.el("table", { className: "kair-table", style: "min-width:1080px !important;" });
      table.appendChild(tpl.el("thead", {}, [tpl.el("tr", {}, [
        tpl.el("th", { textContent: "Items para Revisar", style: "width:30%;" }),
        tpl.el("th", { textContent: "Bueno", style: "width:8%;text-align:center;" }),
        tpl.el("th", { textContent: "Malo", style: "width:8%;text-align:center;" }),
        tpl.el("th", { textContent: "N/A", style: "width:8%;text-align:center;" }),
        tpl.el("th", { textContent: "Recomendaciones", style: "width:18%;" }),
        tpl.el("th", { textContent: "Responsables", style: "width:14%;" }),
        tpl.el("th", { textContent: "Seguimiento", style: "width:14%;" })
      ])]));
      var tbody = tpl.el("tbody");
      (data.items || []).forEach(function (it) {
        tbody.appendChild(tpl.el("tr", {}, [
          tpl.el("td", { style: "font-size:0.8rem;", textContent: it.item }),
          tpl.el("td", { style: "text-align:center;", textContent: it.estado === "BUENO" ? "X" : "" }),
          tpl.el("td", { style: "text-align:center;", textContent: it.estado === "MALO" ? "X" : "" }),
          tpl.el("td", { style: "text-align:center;", textContent: it.estado === "N/A" ? "X" : "" }),
          tpl.el("td", { textContent: it.recomendaciones || "—" }),
          tpl.el("td", { textContent: it.responsables || "—" }),
          tpl.el("td", { textContent: it.seguimiento || "—" })
        ]));
      });
      if ((data.participantes || []).length > 0) {
        tbody.appendChild(tpl.el("tr", {}, [tpl.el("td", { colSpan: 7, className: "kair-table__categoria", textContent: "Participantes" })]));
        (data.participantes || []).forEach(function (p) {
          tbody.appendChild(tpl.el("tr", {}, [
            tpl.el("td", { colSpan: 5, textContent: p.nombre || "—" }),
            tpl.el("td", { colSpan: 2, textContent: p.cargo || "—" })
          ]));
        });
      }
      table.appendChild(tbody);
      tableWrap.appendChild(table);
      return bloque("Resultado de la Inspección", tableWrap, "clipboard-list", botonExportarExcel());
    }

    function inspId() { return ctx.inspectionId; }

    function escapeHtml(s) {
      return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }

    function exportOne(id, format) {
      tpl.toast("Exportando", "Generando " + format.toUpperCase() + "...", "info");
      api.exportInspection(id, format).then(function (res) {
        if (!res.success) throw new Error(res.error && res.error.message);
        if (global.KairExport) global.KairExport.downloadBlob(res.data.blob, res.data.filename);
        tpl.toast("Éxito", "Archivo generado", "success");
      }).catch(function (e) { tpl.toast("Error", e.message, "error"); });
    }

    function del(id) {
      if (!confirm("¿Eliminar esta inspección? Esta acción no se puede deshacer.")) return;
      api.deleteInspection(id).then(function (res) {
        if (!res.success) throw new Error(res.error && res.error.message);
        tpl.toast("Eliminada", "La inspección fue eliminada", "success");
        ctx.go({ name: "historial" });
      }).catch(function (e) { tpl.toast("Error", e.message, "error"); });
    }

    /* 2026-09-21 — Archiva la inspección en la carpeta real de la empresa:
       genera el formato oficial y lo guarda en "Inspeciones realizadas/
       <sede>/<fecha>/". Solo disponible en Electron con empresa configurada. */
    function archivar(insp) {
      if (!api.isElectron) {
        tpl.toast("No disponible", "El archivado en carpeta solo funciona en la aplicación de escritorio", "warning");
        return;
      }
      tpl.toast("Archivando", "Generando formato y guardando en la carpeta de la empresa...", "info");
      api.archivarInspeccion({ id: insp.id, companyId: store.companyId, companyName: store.companyName })
        .then(function (res) {
          if (!res.success) throw new Error((res.error && res.error.message) || "No se pudo archivar");
          tpl.toast("Archivada", "Formato guardado en: " + res.data.path, "success");
        })
        .catch(function (e) { tpl.toast("Error al archivar", e.message, "error"); });
    }

    tpl.refreshIcons();
  }

  global.KairViews = global.KairViews || {};
  global.KairViews.Detalle = Detalle;
})(typeof window !== "undefined" ? window : this);