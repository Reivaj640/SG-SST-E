/* ============================================================
 * K+AIR · Formulario Extintores (GI-FO-026) — Vanilla JS
 * Patrón C — Workflow con sticky footer + tabla 12 columnas
 * ============================================================ */
(function (global) {
  "use strict";

  var T = global.KairInspectionTypes;
  var tpl = global.KairTemplates;
  var api = global.KairAPI;

  function FormExtintores(root, ctx) {
    var store = global.KairStore.getState();
    var meta = T.INSPECTION_TYPES.extintores;
    var editing = ctx.mode === "editar" && ctx.inspectionId;

    var state = {
      date: T.hoyISO(),
      performedBy: "", role: "", site: "", observations: "",
      data: T.emptyExtintoresData(),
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
        state.data = i.data || T.emptyExtintoresData();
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
    function campoId() { campoSeq += 1; return "kmi-f-extintores-" + campoSeq; }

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
    function updateRow(idx, f, v) { state.data.rows[idx][f] = v; }
    function addRow() {
      state.data.rows.push({ ubicacion: "", numero: "", tipo: "", capacidad: "", fechaRecarga: "", fechaVencimiento: "", presion: "", estadoCilindro: "", pasador: "", anillo: "", base: "", observaciones: "" });
      renderAll();
    }
    function removeRow(idx) { state.data.rows.splice(idx, 1); renderAll(); }

    function selectInput(value, options) {
      var s = tpl.el("select", { className: "kair-select" });
      s.appendChild(tpl.el("option", { value: "", textContent: "—" }));
      options.forEach(function (o) {
        s.appendChild(tpl.el("option", { value: o, textContent: o }));
      });
      s.value = value || "";
      return s;
    }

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
      commonBody.appendChild(field("Realizada por *", tpl.el("input", { type: "text", className: "kair-input", placeholder: "Nombre", value: state.performedBy, oninput: function (e) { state.performedBy = e.target.value; } })));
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
         queda FUERA del marco (chip + texto) y el contenido vive en el
         panel. El boton de la derecha es la accion del encabezado. */
      var itemsHead = tpl.el("div", { className: "kair-block__head" }, [
        tpl.el("div", { className: "kair-block__chip" }, [tpl.icon("flame", 15)]),
        tpl.el("div", { className: "kair-block__text" }, [
          tpl.el("div", { className: "kair-block__title", textContent: "Registro de Extintores Inspeccionados" })
        ]),
        tpl.el("button", { type: "button", className: "kair-btn kair-btn-ghost kmi-btn--sm", style: "margin-left:auto;", onclick: addRow }, [tpl.icon("plus", 14), tpl.el("span", { textContent: "Agregar extintor" })])
      ]);
      var itemsCard = tpl.el("section", { className: "kair-block" });
      itemsCard.appendChild(itemsHead);

      var tableWrap = tpl.el("div", { className: "kair-table-wrap" });
      /* 📦1201 · 13 columnas: la tabla necesita un ancho propio (no cabe
         en 1024px) y el scroll horizontal vive en el .kair-table-wrap.
         El max-width se libera para que el ancho propio se respete. */
      var table = tpl.el("table", { className: "kair-table", style: "min-width:1180px;max-width:none !important;" });
      table.appendChild(tpl.el("thead", {}, [tpl.el("tr", {}, [
        tpl.el("th", { textContent: "Ubicación", style: "width:14%;" }),
        tpl.el("th", { textContent: "# Extintor", style: "width:7%;" }),
        tpl.el("th", { textContent: "Tipo", style: "width:6%;" }),
        tpl.el("th", { textContent: "Capacidad", style: "width:6%;" }),
        tpl.el("th", { textContent: "F. Recarga", style: "width:8%;" }),
        tpl.el("th", { textContent: "F. Vencimiento", style: "width:8%;" }),
        tpl.el("th", { textContent: "Presión", style: "width:8%;" }),
        tpl.el("th", { textContent: "Estado Cilindro", style: "width:9%;" }),
        tpl.el("th", { textContent: "Pasador", style: "width:7%;" }),
        tpl.el("th", { textContent: "Anillo", style: "width:7%;" }),
        tpl.el("th", { textContent: "Base", style: "width:7%;" }),
        tpl.el("th", { textContent: "Observaciones", style: "width:9%;" }),
        tpl.el("th", { style: "width:4%;" })
      ])]));

      var tbody = tpl.el("tbody");
      state.data.rows.forEach(function (r, idx) {
        var tr = tpl.el("tr");
        var numero = r.numero || String(idx + 1);
        tr.appendChild(tpl.el("td", {}, [campoDeFila(tpl.el("input", { type: "text", className: "kair-input", placeholder: "Recepción...", value: r.ubicacion, oninput: function (e) { updateRow(idx, "ubicacion", e.target.value); } }), "Ubicación del extintor " + numero)]));
        tr.appendChild(tpl.el("td", {}, [campoDeFila(tpl.el("input", { type: "text", className: "kair-input", value: r.numero, oninput: function (e) { updateRow(idx, "numero", e.target.value); } }), "Número del extintor " + numero)]));
        tr.appendChild(tpl.el("td", {}, [campoDeFila(tpl.el("input", { type: "text", className: "kair-input", placeholder: "ABC", value: r.tipo, oninput: function (e) { updateRow(idx, "tipo", e.target.value); } }), "Tipo del extintor " + numero)]));
        tr.appendChild(tpl.el("td", {}, [campoDeFila(tpl.el("input", { type: "text", className: "kair-input", placeholder: "20 L", value: r.capacidad, oninput: function (e) { updateRow(idx, "capacidad", e.target.value); } }), "Capacidad del extintor " + numero)]));
        tr.appendChild(tpl.el("td", {}, [campoDeFila(tpl.el("input", { type: "date", className: "kair-input", value: r.fechaRecarga, oninput: function (e) { updateRow(idx, "fechaRecarga", e.target.value); } }), "Fecha de recarga del extintor " + numero)]));
        tr.appendChild(tpl.el("td", {}, [campoDeFila(tpl.el("input", { type: "date", className: "kair-input", value: r.fechaVencimiento, oninput: function (e) { updateRow(idx, "fechaVencimiento", e.target.value); } }), "Fecha de vencimiento del extintor " + numero)]));
        var presSel = campoDeFila(selectInput(r.presion, ["OK", "BAJO", "ALTO"]), "Presión del extintor " + numero);
        presSel.oninput = function (e) { updateRow(idx, "presion", e.target.value); };
        tr.appendChild(tpl.el("td", {}, [presSel]));
        var estadoSel = campoDeFila(selectInput(r.estadoCilindro, ["BUENO", "REGULAR", "MALO"]), "Estado del cilindro del extintor " + numero);
        estadoSel.oninput = function (e) { updateRow(idx, "estadoCilindro", e.target.value); };
        tr.appendChild(tpl.el("td", {}, [estadoSel]));
        var pasadorSel = campoDeFila(selectInput(r.pasador, ["BUENO", "MALO"]), "Pasador del extintor " + numero);
        pasadorSel.oninput = function (e) { updateRow(idx, "pasador", e.target.value); };
        tr.appendChild(tpl.el("td", {}, [pasadorSel]));
        var anilloSel = campoDeFila(selectInput(r.anillo, ["BUENO", "MALO"]), "Anillo del extintor " + numero);
        anilloSel.oninput = function (e) { updateRow(idx, "anillo", e.target.value); };
        tr.appendChild(tpl.el("td", {}, [anilloSel]));
        var baseSel = campoDeFila(selectInput(r.base, ["BUENO", "MALO"]), "Base del extintor " + numero);
        baseSel.oninput = function (e) { updateRow(idx, "base", e.target.value); };
        tr.appendChild(tpl.el("td", {}, [baseSel]));
        tr.appendChild(tpl.el("td", {}, [campoDeFila(tpl.el("input", { type: "text", className: "kair-input", value: r.observaciones, oninput: function (e) { updateRow(idx, "observaciones", e.target.value); } }), "Observaciones del extintor " + numero)]));
        tr.appendChild(tpl.el("td", {}, [tpl.el("button", { type: "button", className: "kair-btn kair-btn-danger kmi-btn--sm", "aria-label": "Eliminar", title: "Eliminar", onclick: function () { removeRow(idx); } }, [tpl.icon("trash-2", 14)])]));
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      tableWrap.appendChild(table);

      /* el panel va sin padding: la tabla ocupa todo el ancho del bloque */
      var itemsBody = tpl.el("div", { className: "kair-block__panel", style: "padding:0;" });
      itemsBody.appendChild(tableWrap);
      var obsExtId = campoId();
      itemsBody.appendChild(tpl.el("div", { style: "padding:16px;border-top:1px solid var(--kair-border);" }, [
        tpl.el("label", { className: "kair-form-label", for: obsExtId, textContent: "Observaciones generales" }),
        tpl.el("textarea", { id: obsExtId, className: "kair-textarea", rows: 2, value: state.data.observaciones, oninput: function (e) { state.data.observaciones = e.target.value; } })
      ]));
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
      var payload = { type: "extintores", date: state.date, performedBy: state.performedBy, role: state.role, site: state.site, observations: state.observations, status: "Completada", data: state.data, companyId: store.companyId, companyName: store.companyName };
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
  global.KairViews.FormExtintores = FormExtintores;
})(typeof window !== "undefined" ? window : this);