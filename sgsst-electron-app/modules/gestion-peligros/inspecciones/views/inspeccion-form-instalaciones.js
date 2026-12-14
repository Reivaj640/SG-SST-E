/* ============================================================
 * K+AIR · Formulario Instalaciones (GI-FO-025) — Vanilla JS
 * Patrón C — Tabla con 5 categorias y respuestas SI/NO/N/A
 * ============================================================ */
(function (global) {
  "use strict";

  var T = global.KairInspectionTypes;
  var tpl = global.KairTemplates;
  var api = global.KairAPI;

  function FormInstalaciones(root, ctx) {
    var store = global.KairStore.getState();
    var meta = T.INSPECTION_TYPES.instalaciones;
    var editing = ctx.mode === "editar" && ctx.inspectionId;

    var state = {
      date: T.hoyISO(),
      performedBy: "", role: "", site: "", observations: "",
      data: T.emptyInstalacionesData(),
      savedId: editing ? ctx.inspectionId : null,
      saving: false,
      loadError: ""
    };

    /* 📦1201 · El contador de ids vive en el closure de la vista y se
       inicializa ANTES del primer render: si se declarara despues, el
       primer render ya dibujaria los ids como "NaN". */
    var campoSeq = 0;

    var wrap = tpl.el("div", { className: "kair-app", style: "height:100%;display:flex;flex-direction:column;min-height:0;" });
    var main = tpl.el("main", { className: "kair-main", style: "max-width:1600px;" });

    wrap.appendChild(buildHeader());
    wrap.appendChild(main);
    root.appendChild(wrap);

    if (editing) load();
    renderAll();

    function buildHeader() {
      return tpl.buildHeader({
        onBack: function () { ctx.go({ name: "hub" }); },
        breadcrumb: [
          { label: "Dashboard", onClick: function () { ctx.go({ name: "hub" }); } },
          { label: meta.shortTitle }
        ],
        title: meta.title, companyName: store.companyName, contextLabel: "SG-SST",
        actions: [
          { label: "Exportar PDF", variant: "secondary", icon: tpl.icon("file-down", 15), onClick: function () { exportOne("pdf"); } },
          { label: "Exportar Excel", variant: "secondary", icon: tpl.icon("file-down", 15), onClick: function () { exportOne("xlsx"); } },
          { label: "Guardar", variant: "primary", icon: tpl.icon("save", 15), onClick: save, disabled: state.saving }
        ]
      });
    }

    function load() {
      api.getInspection(ctx.inspectionId).then(function (res) {
        /* 📦1200 · Si la carga falla NO se sigue como si nada: el formulario
           quedaba en blanco y, como savedId ya venia informado, "Guardar"
           terminaba ACTUALIZANDO el registro con contenido vacio (se perdia
           lo que el consultor ya habia diligenciado). */
        if (!res.success) { falloCarga((res.error && res.error.message) || "No se pudo cargar la inspeccion"); return; }
        var i = res.data.inspection;
        state.date = T.isoDeFecha(i.date);
        state.performedBy = i.performedBy;
        state.role = i.role || ""; state.site = i.site || "";
        state.observations = i.observations || "";
        state.data = i.data || T.emptyInstalacionesData();
        state.savedId = i.id;
        renderAll();
      }).catch(function (e) { falloCarga(e.message); });
    }

    /* 📦1200 · LA CARGA FALLO: el formulario queda en blanco y el guardado
       se BLOQUEA. Antes "Guardar" actualizaba el registro con contenido
       vacio y se perdia lo diligenciado. */
    function falloCarga(msg) {
      state.loadError = msg || "No se pudo cargar la inspeccion";
      renderAll();
      tpl.toast("Error al cargar", state.loadError + ". Vuelve al historial e intentalo de nuevo; no se guardo nada.", "error");
    }

    /* 📦1201 · Cada control lleva id y su <label> lo apunta con "for": sin
       esa asociacion el lector de pantalla anuncia un campo sin nombre.
       El id lleva el prefijo del formulario y un contador que vive en el
       closure de la vista (asi no colisiona con otra pantalla). */
    function campoId() { campoSeq += 1; return "kmi-f-instalaciones-" + campoSeq; }

    function field(label, input) {
      var id = input.getAttribute("id") || campoId();
      input.setAttribute("id", id);
      return tpl.el("div", {}, [tpl.el("label", { className: "kair-form-label", for: id, textContent: label }), input]);
    }

    /* 📦1201 · Un control dentro de una tabla no puede depender del <th>:
       son miles de filas y el lector necesita saber a cual pertenece. */
    function campoDeFila(input, etiqueta) {
      input.setAttribute("id", campoId());
      input.setAttribute("aria-label", etiqueta);
      return input;
    }
    function updateItem(idx, f, v) { state.data.items[idx][f] = v; }
    function updateMeta(f, v) { state.data[f] = v; }

    function renderAll() {
      main.innerHTML = "";

      main.appendChild(tpl.buildCard(null, tpl.el("div", { className: "kair-format-banner" }, [
        tpl.el("div", {}, [
          tpl.el("div", { className: "kair-format-banner__meta" }, [
            tpl.el("span", { className: "kair-format-banner__code", textContent: meta.code }),
            tpl.el("span", { className: "kair-format-banner__rev", textContent: meta.revision })
          ]),
          tpl.el("h2", { className: "kair-format-banner__title", textContent: "PROCESO DE GESTIÓN INTEGRAL · " + meta.title })
        ]),
        state.savedId ? tpl.el("span", { className: "kair-status kair-status--completada", textContent: "Guardada · ID: " + state.savedId.slice(-8) }) : null
      ])));

      var commonBody = tpl.el("div", { className: "kair-grid kair-grid--4" });
      commonBody.appendChild(field("Fecha", tpl.el("input", { type: "date", className: "kair-input", value: state.date, oninput: function (e) { state.date = e.target.value; } })));
      commonBody.appendChild(field("Realizada por *", tpl.el("input", { type: "text", className: "kair-input", value: state.performedBy, oninput: function (e) { state.performedBy = e.target.value; } })));
      commonBody.appendChild(field("Cargo", tpl.el("input", { type: "text", className: "kair-input", value: state.role, oninput: function (e) { state.role = e.target.value; } })));
      commonBody.appendChild(field("Sede / Sitio", tpl.el("input", { type: "text", className: "kair-input", value: state.site, oninput: function (e) { state.site = e.target.value; } })));
      /* 📦1200 · Si la carga fallo se dice EN PANTALLA: el formulario esta
         vacio y el guardado esta bloqueado. */
      if (state.loadError) {
        main.appendChild(tpl.el("div", {
          style: "padding:12px 16px;margin-bottom:16px;border:1px solid var(--kair-red);border-radius:10px;background:var(--kair-red-soft);color:var(--kair-red);font-size:0.875rem;line-height:1.5;",
          textContent: "No se pudo cargar esta inspeccion (" + state.loadError + "). El formulario esta vacio y el guardado esta bloqueado: vuelve al historial e intentalo de nuevo."
        }));
      }
      main.appendChild(tpl.buildCard("Datos de la Inspección", commonBody));

      /* 📦1201 · La seccion pasa al bloque con marco del shared: el titulo
         queda FUERA del marco (chip + texto) y el contenido vive en el panel. */
      var itemsHead = tpl.el("div", { className: "kair-block__head" }, [
        tpl.el("div", { className: "kair-block__chip" }, [tpl.icon("building-2", 15)]),
        tpl.el("div", { className: "kair-block__text" }, [
          tpl.el("div", { className: "kair-block__title", textContent: "Lista de Verificación de Instalaciones" })
        ])
      ]);
      var itemsCard = tpl.el("section", { className: "kair-block" });
      itemsCard.appendChild(itemsHead);

      var tableWrap = tpl.el("div", { className: "kair-table-wrap" });
      var table = tpl.el("table", { className: "kair-table" });
      table.appendChild(tpl.el("thead", {}, [tpl.el("tr", {}, [
        tpl.el("th", { textContent: "Item Revisión", style: "width:30%;" }),
        tpl.el("th", { textContent: "Respuesta", style: "width:14%;text-align:center;" }),
        tpl.el("th", { textContent: "Observaciones", style: "width:18%;" }),
        tpl.el("th", { textContent: "Compromisos", style: "width:18%;" }),
        tpl.el("th", { textContent: "Responsable - Fechas", style: "width:10%;" }),
        tpl.el("th", { textContent: "Seguimiento - Estado", style: "width:10%;" })
      ])]));

      var tbody = tpl.el("tbody");
      // Group items by categoria preserving order
      var currentCat = "";
      state.data.items.forEach(function (it, idx) {
        if (it.categoria !== currentCat) {
          currentCat = it.categoria;
          tbody.appendChild(tpl.el("tr", {}, [tpl.el("td", { colSpan: 6, className: "kair-table__categoria", textContent: currentCat })]));
        }
        var tr = tpl.el("tr");
        var nombre = it.item || String(idx + 1);
        tr.appendChild(tpl.el("td", { style: "font-size:0.8rem;", textContent: it.item }));
        var tdResp = tpl.el("td", { style: "text-align:center;" });
        var rg = tpl.el("div", { className: "kair-radio-group", style: "margin:0 auto;" });
        ["SI", "NO", "N/A"].forEach(function (v) {
          var key = v === "N/A" ? "na" : v.toLowerCase();
          rg.appendChild(tpl.el("button", {
            type: "button",
            className: "kair-radio kair-radio--" + key + " " + (it.respuesta === v ? "is-active" : ""),
            "aria-label": "Respuesta " + v + " de " + nombre,
            "aria-pressed": it.respuesta === v ? "true" : "false",
            onclick: function () { state.data.items[idx].respuesta = v; renderAll(); },
            textContent: v
          }));
        });
        tdResp.appendChild(rg);
        tr.appendChild(tdResp);
        tr.appendChild(tpl.el("td", {}, [campoDeFila(tpl.el("input", { type: "text", className: "kair-input", value: it.observaciones, oninput: function (e) { updateItem(idx, "observaciones", e.target.value); } }), "Observaciones de " + nombre)]));
        tr.appendChild(tpl.el("td", {}, [campoDeFila(tpl.el("input", { type: "text", className: "kair-input", value: it.compromisos, oninput: function (e) { updateItem(idx, "compromisos", e.target.value); } }), "Compromisos de " + nombre)]));
        tr.appendChild(tpl.el("td", {}, [campoDeFila(tpl.el("input", { type: "text", className: "kair-input", value: it.responsable, oninput: function (e) { updateItem(idx, "responsable", e.target.value); } }), "Responsable y fechas de " + nombre)]));
        tr.appendChild(tpl.el("td", {}, [campoDeFila(tpl.el("input", { type: "text", className: "kair-input", value: it.seguimiento, oninput: function (e) { updateItem(idx, "seguimiento", e.target.value); } }), "Seguimiento y estado de " + nombre)]));
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      tableWrap.appendChild(table);

      /* el panel va sin padding: la tabla ocupa todo el ancho del bloque */
      var itemsBody = tpl.el("div", { className: "kair-block__panel", style: "padding:0;" });
      itemsBody.appendChild(tableWrap);

      var metaGrid = tpl.el("div", { style: "padding:16px;border-top:1px solid var(--kair-border);", className: "kair-grid kair-grid--3" });
      metaGrid.appendChild(field("Inspeccionado por", tpl.el("input", { className: "kair-input", value: state.data.inspeccionadoPor, oninput: function (e) { updateMeta("inspeccionadoPor", e.target.value); } })));
      metaGrid.appendChild(field("Cargo", tpl.el("input", { className: "kair-input", value: state.data.cargo, oninput: function (e) { updateMeta("cargo", e.target.value); } })));
      metaGrid.appendChild(field("Firma", tpl.el("input", { className: "kair-input", placeholder: "Nombre completo", value: state.data.firma, oninput: function (e) { updateMeta("firma", e.target.value); } })));
      itemsBody.appendChild(metaGrid);

      itemsCard.appendChild(itemsBody);
      main.appendChild(itemsCard);

      main.appendChild(tpl.buildCard("Observaciones Generales", tpl.el("textarea", {
        id: campoId(),
        className: "kair-textarea", rows: 3,
        "aria-label": "Observaciones generales de la inspección",
        placeholder: "Observaciones generales de la inspección, hallazgos y recomendaciones...",
        value: state.observations,
        oninput: function (e) { state.observations = e.target.value; }
      })));

      var footer = tpl.el("div", { className: "kair-sticky-footer no-print" }, [
        tpl.el("span", { className: "kair-text-xs kair-text-muted", textContent: state.savedId ? "Inspección guardada." : "Complete los campos y guarde." }),
        tpl.el("div", { className: "kair-flex kair-gap-2" }, [
          tpl.el("button", { type: "button", className: "kair-btn kair-btn-ghost", onclick: function () { ctx.go({ name: "hub" }); } }, [tpl.icon("x", 15), tpl.el("span", { textContent: "Cancelar" })]),
          tpl.el("button", { type: "button", className: "kair-btn kair-btn-primary", onclick: save, disabled: state.saving }, [tpl.icon("save", 15), tpl.el("span", { textContent: state.saving ? "Guardando..." : (state.savedId ? "Actualizar" : "Guardar") })])
        ])
      ]);
      main.appendChild(footer);
      tpl.refreshIcons();
    }

    function save() {
      /* 📦1200 · Con la carga fallida NO se guarda: el formulario esta
         vacio y "Guardar" terminaria actualizando el registro con
         contenido vacio. */
      if (state.loadError) {
        tpl.toast("Atención", "No se pudo cargar esta inspeccion: no se puede guardar encima. Vuelve al historial e intentalo de nuevo.", "error");
        return;
      }
      if (!state.performedBy.trim()) { tpl.toast("Validación", "El campo 'Realizada por' es obligatorio", "warning"); return; }
      state.saving = true; renderAll();
      var payload = { type: "instalaciones", date: state.date, performedBy: state.performedBy, role: state.role, site: state.site, observations: state.observations, status: "Completada", data: state.data, companyId: store.companyId, companyName: store.companyName };
      var p = state.savedId ? api.updateInspection(state.savedId, payload) : api.createInspection(payload);
      p.then(function (res) {
        if (!res.success) throw new Error(res.error && res.error.message);
        state.savedId = res.data.inspection.id;
        tpl.toast("Inspección guardada", "La inspección quedó registrada correctamente", "success");
        ctx.go({ name: "historial" });
      }).catch(function (e) { tpl.toast("Error al guardar", e.message, "error"); state.saving = false; renderAll(); });
    }

    function exportOne(format) {
      if (!state.savedId) { tpl.toast("Atención", "Guarde la inspección antes de exportar", "warning"); return; }
      tpl.toast("Exportando", "Generando " + format.toUpperCase() + "...", "info");
      api.exportInspection(state.savedId, format).then(function (res) {
        if (!res.success) throw new Error(res.error && res.error.message);
        if (global.KairExport) global.KairExport.downloadBlob(res.data.blob, res.data.filename);
        tpl.toast("Éxito", "Archivo generado", "success");
      }).catch(function (e) { tpl.toast("Error", e.message, "error"); });
    }

    tpl.refreshIcons();
  }

  global.KairViews = global.KairViews || {};
  global.KairViews.FormInstalaciones = FormInstalaciones;
})(typeof window !== "undefined" ? window : this);