// main/plan-informe-pdf.js · 📦1183 · El PDF del Informe Gerencial del Plan de Trabajo.
//
// QUÉ ES ESTE ARCHIVO
// Es un módulo PURO: recibe el resumen YA CALCULADO y devuelve los bytes del PDF.
// No lee el Excel, no conoce la empresa y NO calcula ningún número: el único que
// tiene el dato es el módulo de la vista (plan-view.html), y este archivo dibuja
// lo que le mandan. Un PDF que calcula por su cuenta puede mentir; uno que dibuja
// lo que le mandan, no.
//
// REGLAS DEL REPO QUE RESPETA
//  · Sin emojis ni checkmarks: las fuentes estándar de pdf-lib (WinAnsi) no los
//    pueden codificar y el PDF se cae al escribir (medido en roles-resp).
//  · Los colores son los tokens del módulo (--kair-* de plan-view.html), no unos
//    inventados: el PDF tiene que verse como la pantalla.
//  · Sin Electron y sin disco: se puede probar en Node (main/test-plan-informe-1183.js).
//  · 📦1183 · PÁGINAS: el plan de un cliente real no cabe en una hoja (13 líneas,
//    12 meses, hasta 8 puntos críticos). El módulo pagina: si algo no cabe,
//    abre hoja y repite la cabecera de la tabla. Un informe gerencial que corta
//    el dato a la mitad es un informe que MIENTE.
//
// Uso: const { construirInformePdf } = require('./main/plan-informe-pdf');

'use strict';

const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');

// ── Los tokens del módulo (los mismos de plan-view.html) ─────────────────
const COLOR = {
  azul: rgb(0.13, 0.34, 0.72),   // #2057B8  --kair-blue
  tinta: rgb(0.08, 0.13, 0.24),  // #14213D  --kair-text
  gris: rgb(0.45, 0.50, 0.59),   // #748096  --kair-text-2
  tenue: rgb(0.60, 0.64, 0.72),  // #9AA4B8  --kair-text-3
  linea: rgb(0.91, 0.92, 0.93),  // #E8EBEE  --kair-border
  verde: rgb(0.11, 0.72, 0.53),  // #1BB888  --kair-green
  ambar: rgb(0.91, 0.64, 0.14),  // #E7A224  --kair-amber
  rojo: rgb(0.85, 0.33, 0.39),   // #DA5563  --kair-red
  azulSoft: rgb(0.93, 0.95, 0.99) // #EDF3FC  --kair-blue-soft
};

const PAGINA = { w: 612, h: 792, margen: 54 };
const PIE = 34; // espacio reservado abajo: el pie de página nunca se pisa
const ALTO_FILA = 15;

// ── Texto: envolver en varias líneas ─────────────────────────────────────
function envolver(texto, fuente, tamano, anchoMax) {
  var palabras = String(texto == null ? '' : texto).split(/\s+/).filter(Boolean);
  var lineas = [];
  var actual = '';
  palabras.forEach(function (p) {
    var prueba = actual ? actual + ' ' + p : p;
    if (actual && fuente.widthOfTextAtSize(prueba, tamano) > anchoMax) {
      lineas.push(actual);
      actual = p;
    } else {
      actual = prueba;
    }
  });
  if (actual) lineas.push(actual);
  return lineas;
}

/* ── El flujo: la hoja actual y la posición vertical ───────────────────────
   Todo el dibujo pasa por acá, para que una sola función decida cuándo
   abrir hoja. Si "alto" no cabe, se abre hoja nueva y se sigue. */
function crearFlujo(doc, fuentes) {
  return { doc: doc, fuentes: fuentes, pagina: null, hojas: 0, y: 0 };
}

function abrirHoja(flujo) {
  var p = flujo.doc.addPage([PAGINA.w, PAGINA.h]);
  flujo.pagina = p;
  flujo.hojas += 1;
  flujo.y = PAGINA.h - PAGINA.margen;
  if (flujo.hojas > 1) {
    // Cabecera corta de la continuación: el lector sabe dónde está.
    p.drawText('INFORME GERENCIAL  ·  Plan de Trabajo Anual SST', {
      x: PAGINA.margen, y: flujo.y, size: 8, font: flujo.fuentes.bold, color: COLOR.azul
    });
    flujo.y -= 6;
    p.drawLine({
      start: { x: PAGINA.margen, y: flujo.y },
      end: { x: PAGINA.w - PAGINA.margen, y: flujo.y },
      thickness: 0.6, color: COLOR.linea
    });
    flujo.y -= 18;
  }
  return p;
}

/* Si no cabe "alto" en la hoja actual, abre una nueva. */
function asegurar(flujo, alto) {
  if (flujo.y - alto < PAGINA.margen + PIE) abrirHoja(flujo);
  return flujo.y;
}

/* ── Encabezado de sección ──────────────────────────────────────────────── */
function seccion(flujo, titulo) {
  asegurar(flujo, 40);
  flujo.pagina.drawText(String(titulo).toUpperCase(), {
    x: PAGINA.margen, y: flujo.y, size: 8.5, font: flujo.fuentes.bold, color: COLOR.azul
  });
  flujo.y -= 5;
  flujo.pagina.drawLine({
    start: { x: PAGINA.margen, y: flujo.y },
    end: { x: PAGINA.w - PAGINA.margen, y: flujo.y },
    thickness: 0.6, color: COLOR.linea
  });
  flujo.y -= 18;
  return flujo;
}

/* ── Párrafo (parte en varias hojas si hace falta) ──────────────────────── */
function parrafo(flujo, texto, tamano) {
  var t = tamano || 9.5;
  var ancho = PAGINA.w - PAGINA.margen * 2;
  envolver(texto, flujo.fuentes.normal, t, ancho).forEach(function (l) {
    asegurar(flujo, t * 1.42);
    flujo.pagina.drawText(l, {
      x: PAGINA.margen, y: flujo.y, size: t, font: flujo.fuentes.normal, color: COLOR.tinta
    });
    flujo.y -= t * 1.42;
  });
  return flujo;
}

/* ── Tabla: si no cabe, sigue en la hoja siguiente con su cabecera ──────── */
function tabla(flujo, cabeceras, filas, anchos) {
  var util = PAGINA.w - PAGINA.margen * 2;

  function cabecera() {
    flujo.pagina.drawRectangle({
      x: PAGINA.margen, y: flujo.y - ALTO_FILA + 4, width: util, height: ALTO_FILA,
      color: COLOR.azulSoft
    });
    var cx = PAGINA.margen;
    cabeceras.forEach(function (h, i) {
      flujo.pagina.drawText(String(h), {
        x: cx + 5, y: flujo.y - 7, size: 8, font: flujo.fuentes.bold,
        color: i === 0 ? COLOR.azul : COLOR.gris
      });
      cx += anchos[i];
    });
    flujo.y -= ALTO_FILA;
  }

  asegurar(flujo, ALTO_FILA * 2);
  cabecera();

  // 📦1183 · La primera columna (el nombre de la línea del plan) es larga:
  // se ENVUELVE y la fila crece. Sin esto el nombre se encima con las
  // columnas de números (medido: "SISTEMA DE GESTION... 12  1  92%").
  var diseno = filas.map(function (fila) {
    var lineas = envolver(String(fila[0] == null ? '' : fila[0]), flujo.fuentes.normal, 8.5, anchos[0] - 10);
    if (!lineas.length) lineas = [''];
    return { fila: fila, lineas: lineas, alto: Math.max(ALTO_FILA, lineas.length * 11 + 5) };
  });

  diseno.forEach(function (d, r) {
    if (r % 2 === 1) {
      flujo.pagina.drawRectangle({
        x: PAGINA.margen, y: flujo.y - d.alto + 4, width: util, height: d.alto,
        color: rgb(0.98, 0.99, 0.99)
      });
    }
    d.lineas.forEach(function (l, i) {
      flujo.pagina.drawText(l, {
        x: PAGINA.margen + 5, y: flujo.y - 7 - i * 11, size: 8.5,
        font: flujo.fuentes.normal, color: COLOR.tinta
      });
    });
    var cx2 = PAGINA.margen + anchos[0];
    d.fila.slice(1).forEach(function (celda, i) {
      flujo.pagina.drawText(String(celda), {
        x: cx2 + 5, y: flujo.y - 7, size: 8.5,
        font: flujo.fuentes.bold, color: COLOR.tinta
      });
      cx2 += anchos[i + 1];
    });
    flujo.y -= d.alto;
    // Si la fila siguiente no entra, cambia de hoja y repite la cabecera.
    if (r < diseno.length - 1 && flujo.y - ALTO_FILA < PAGINA.margen + PIE) {
      abrirHoja(flujo);
      cabecera();
    }
  });

  flujo.pagina.drawLine({
    start: { x: PAGINA.margen, y: flujo.y + 4 },
    end: { x: PAGINA.margen + util, y: flujo.y + 4 },
    thickness: 0.6, color: COLOR.linea
  });
  flujo.y -= 8;
  return flujo;
}

/* ── Cajas de indicadores (3 por fila) ──────────────────────────────────── */
function indicadores(flujo, lista) {
  var util = PAGINA.w - PAGINA.margen * 2;
  var gap = 10;
  var ancho = (util - gap * 2) / 3;
  var alto = 44;
  var i = 0;
  while (i < lista.length) {
    var fila = lista.slice(i, i + 3);
    asegurar(flujo, alto + 8);
    fila.forEach(function (ind, j) {
      var x = PAGINA.margen + j * (ancho + gap);
      flujo.pagina.drawRectangle({
        x: x, y: flujo.y - alto, width: ancho, height: alto,
        borderColor: COLOR.linea, borderWidth: 0.7, color: rgb(1, 1, 1)
      });
      flujo.pagina.drawRectangle({
        x: x, y: flujo.y - alto, width: 3, height: alto, color: ind.color || COLOR.azul
      });
      flujo.pagina.drawText(String(ind.label), {
        x: x + 11, y: flujo.y - 14, size: 7.5, font: flujo.fuentes.normal, color: COLOR.gris
      });
      flujo.pagina.drawText(String(ind.valor), {
        x: x + 11, y: flujo.y - 31, size: 15, font: flujo.fuentes.bold, color: COLOR.tinta
      });
      if (ind.nota) {
        flujo.pagina.drawText(String(ind.nota), {
          x: x + 11, y: flujo.y - alto + 8, size: 7, font: flujo.fuentes.normal, color: COLOR.tenue
        });
      }
    });
    flujo.y -= alto + 8;
    i += 3;
  }
  return flujo;
}

/* ── 📦1187 · Las pendientes van en TARJETAS POR GRUPO ──────────────────
   La tarjeta dice a qué grupo pertenecen las actividades de adentro
   (grupo padre > subgrupo > fase). El módulo NO calcula nada: los grupos
   y sus cuentas llegan armados desde la vista. */
function gruposDePendientes(flujo, grupos) {
  var anchoTotal = PAGINA.w - PAGINA.margen * 2;
  (grupos || []).forEach(function (g) {
    var ruta = (g.ruta || []).filter(function (r) { return !!r; });
    var nCeldas = Number(g.nCeldas) || 0;
    var nAct = Number(g.nAct) || (g.items || []).length;
    /* 📦1189 · Un grupo sin actividad propia NO dice "0 act. · 0 celdas":
       suena a que no tiene nada pendiente. Su NOTA lo explica. */
    var cuenta = nAct > 0
      ? nAct + ' act. · ' + nCeldas + (nCeldas === 1 ? ' celda' : ' celdas')
      : '';
    var anchoCuenta = cuenta ? flujo.fuentes.bold.widthOfTextAtSize(cuenta, 8) : 0;
    var anchoDisp = Math.max(160, anchoTotal - anchoCuenta - 14);
    var titulos = ruta.length ? envolver(ruta.join('  ›  '), flujo.fuentes.bold, 9.5, anchoDisp) : [];
    asegurar(flujo, titulos.length * 12 + 30);
    /* La cuenta va al LADO del titulo del grupo, nunca debajo. */
    if (titulos.length){
      /* El grupo padre en gris y el programa en negrita: se ve de quien es. */
      var sep = '  ›  ';
      var anchoPrevio = ruta.length === 2
        ? flujo.fuentes.normal.widthOfTextAtSize(ruta[0] + sep, 9.5)
        : 0;
      if (ruta.length === 2 && titulos.length === 1
          && anchoPrevio + flujo.fuentes.bold.widthOfTextAtSize(ruta[1], 9.5) <= anchoDisp){
        flujo.pagina.drawText(ruta[0] + sep, {
          x: PAGINA.margen, y: flujo.y, size: 9.5, font: flujo.fuentes.normal, color: COLOR.gris
        });
        flujo.pagina.drawText(ruta[1], {
          x: PAGINA.margen + anchoPrevio, y: flujo.y, size: 9.5, font: flujo.fuentes.bold, color: COLOR.tinta
        });
      } else {
        flujo.pagina.drawText(titulos[0], {
          x: PAGINA.margen, y: flujo.y, size: 9.5, font: flujo.fuentes.bold, color: COLOR.tinta
        });
      }
      if (cuenta){
        flujo.pagina.drawText(cuenta, {
          x: PAGINA.w - PAGINA.margen - anchoCuenta, y: flujo.y, size: 8,
          font: flujo.fuentes.bold, color: COLOR.gris
        });
      }
      flujo.y -= 12;
      for (var t = 1; t < titulos.length; t++){
        flujo.pagina.drawText(titulos[t], {
          x: PAGINA.margen, y: flujo.y, size: 9.5, font: flujo.fuentes.bold, color: COLOR.tinta
        });
        flujo.y -= 12;
      }
      flujo.pagina.drawLine({
        start: { x: PAGINA.margen, y: flujo.y + 3 },
        end: { x: PAGINA.w - PAGINA.margen, y: flujo.y + 3 },
        thickness: 0.6, color: COLOR.linea
      });
      flujo.y -= 9;
    } else if (cuenta){
      flujo.pagina.drawText(cuenta, {
        x: PAGINA.w - PAGINA.margen - anchoCuenta, y: flujo.y, size: 8,
        font: flujo.fuentes.bold, color: COLOR.gris
      });
      flujo.y -= 12;
    }
    /* 📦1189 · La NOTA del grupo padre (cuantos programas tiene). */
    if (g.nota){
      asegurar(flujo, 26);
      envolver(String(g.nota), flujo.fuentes.normal, 8.5, anchoTotal).forEach(function (lineaNota){
        flujo.pagina.drawText(lineaNota, {
          x: PAGINA.margen, y: flujo.y, size: 8.5, font: flujo.fuentes.normal, color: COLOR.gris
        });
        flujo.y -= 11;
      });
      flujo.y -= 2;
    }
    (g.items || []).forEach(function (c) { pendiente(flujo, c, anchoTotal); });
    flujo.y -= 8;
  });
  return flujo;
}

/* ── Una actividad pendiente (va adentro de la tarjeta de su grupo) ── */
/* 📦1187 · La actividad va INDENTADA: se ve que pertenece a la tarjeta
   de arriba. */
function pendiente(flujo, c, anchoTotal) {
  var sangria = 12;
    var n = Number(c.n) || 0;
    var detalle = n + (n === 1 ? ' celda pendiente' : ' celdas pendientes') +
      (c.meses && c.meses.length ? ' (' + c.meses.join(', ') + ')' : '') +
      (Number(c.cerradas) > 0 ? ' · mes ya cerrado' : '');
    // 📦1183 · El detalle se alinea a la derecha: nunca se sale del margen
    // y el título se envuelve en el espacio que sobra.
    var anchoDet = flujo.fuentes.bold.widthOfTextAtSize(detalle, 8.5);
    var anchoTexto = Math.max(140, anchoTotal - anchoDet - 14 - sangria);
    /* 📦1189 · La fase (nivel 3) ya no es un nivel de tarjeta: se dice en la
       linea de la actividad, para no perderla. */
    var fase = (c.ruta || [])[2] || '';
    var titulo = String(c.nombre || '') + (c.resp ? '  ·  ' + c.resp : '')
      + (fase ? '  ·  ' + fase : '');
    var partes = envolver(titulo, flujo.fuentes.normal, 9, anchoTexto);
    asegurar(flujo, partes.length * 12 + 6);
    flujo.pagina.drawText(partes[0] || '', {
      x: PAGINA.margen + sangria, y: flujo.y, size: 9, font: flujo.fuentes.normal, color: COLOR.tinta
    });
    flujo.pagina.drawText(detalle, {
      x: PAGINA.w - PAGINA.margen - anchoDet, y: flujo.y, size: 8.5, font: flujo.fuentes.bold,
      color: Number(c.cerradas) > 0 ? COLOR.rojo : COLOR.ambar
    });
    flujo.y -= 13;
    for (var i = 1; i < partes.length; i++) {
      flujo.pagina.drawText(partes[i], {
        x: PAGINA.margen + sangria, y: flujo.y, size: 9, font: flujo.fuentes.normal, color: COLOR.tinta
      });
      flujo.y -= 12;
    }
}

/* ── Pie: se dibuja al final en TODAS las hojas ─────────────────────────── */
function pieFinal(doc, fuentes) {
  var total = doc.getPageCount();
  for (var i = 0; i < total; i++) {
    var p = doc.getPage(i);
    p.drawLine({
      start: { x: PAGINA.margen, y: PAGINA.margen - 6 },
      end: { x: PAGINA.w - PAGINA.margen, y: PAGINA.margen - 6 },
      thickness: 0.6, color: COLOR.linea
    });
    p.drawText('K+AIR  ·  Informe gerencial del Plan de Trabajo Anual', {
      x: PAGINA.margen, y: PAGINA.margen - 20, size: 7.5, font: fuentes.normal, color: COLOR.tenue
    });
    p.drawText('Página ' + (i + 1) + ' de ' + total, {
      x: PAGINA.w - PAGINA.margen - 62, y: PAGINA.margen - 20, size: 7.5, font: fuentes.normal, color: COLOR.tenue
    });
  }
}

/* ── El PDF ──────────────────────────────────────────────────────────────── */
/**
 * Construye el PDF del informe gerencial.
 * @param {object} datos {empresa, anio, generado, archivo, kpi, resumen, conclusion,
 *                         mensual[], lineas[], pendientes[], pendientesCeldas,
 *                         grupos[]}
 *   Cada pendiente: {nombre, resp, linea, grupo, ruta[], n, meses[], cerradas}
 *   (la ruta es la clasificacion: grupo padre > subgrupo > fase).
 *   Cada grupo: {ruta[], nAct, nCeldas, urgentes, items[]}
 * @returns {Promise<Buffer>} los bytes del PDF
 */
async function construirInformePdf(datos) {
  var d = datos || {};
  var k = d.kpi || {};
  /* 📦1199 · El corte (lo que ya debía estar hecho a esta fecha): el PDF
     lo DIBUJA, no lo calcula. */
  var a = d.aLaFecha || { aplica: false, pct: null, celdas: 0, ejecutadas: 0, pendientes: 0 };

  var doc = await PDFDocument.create();
  var normal = await doc.embedFont(StandardFonts.Helvetica);
  var bold = await doc.embedFont(StandardFonts.HelveticaBold);
  var fuentes = { normal: normal, bold: bold };

  var flujo = crearFlujo(doc, fuentes);
  abrirHoja(flujo);
  var y = flujo.y;

  /* ── Encabezado ── */
  flujo.pagina.drawText('INFORME GERENCIAL', {
    x: PAGINA.margen, y: y, size: 8, font: bold, color: COLOR.azul
  });
  y -= 20;
  flujo.pagina.drawText('Plan de Trabajo Anual SST', {
    x: PAGINA.margen, y: y, size: 19, font: bold, color: COLOR.tinta
  });
  y -= 13;
  flujo.pagina.drawText('Año ' + (d.anio || ''), {
    x: PAGINA.margen, y: y, size: 9.5, font: normal, color: COLOR.gris
  });
  y -= 14;

  var meta = [];
  if (d.empresa) meta.push(d.empresa);
  if (d.generado) meta.push('Generado el ' + d.generado);
  if (d.archivo) meta.push('Fuente: ' + d.archivo);
  if (meta.length) {
    y = parrafo(flujo, meta.join('  ·  '), 8).y;
    y -= 4;
  }
  flujo.pagina.drawLine({
    start: { x: PAGINA.margen, y: y },
    end: { x: PAGINA.w - PAGINA.margen, y: y },
    thickness: 1, color: COLOR.azul
  });
  flujo.y = y - 20;

  /* ── 1 · Resumen ejecutivo ── */
  seccion(flujo, '1 · Resumen ejecutivo');
  parrafo(flujo, d.resumen || '', 9.5);
  flujo.y -= 12;

  /* ── 2 · Indicadores ── */
  seccion(flujo, '2 · Indicadores del plan');
  var linea = [
    { label: 'Celdas programadas', valor: String(k.programadas || 0), nota: 'con marca en el Excel', color: COLOR.azul },
    { label: 'Celdas ejecutadas', valor: String(k.realizadas || 0), nota: 'marcadas como cumplidas', color: COLOR.verde },
    { label: 'Celdas pendientes', valor: String(k.pendientes || 0), nota: 'marcadas como pendientes', color: COLOR.ambar },
    { label: 'Celdas vencidas', valor: String(k.vencidas || 0), nota: 'en meses ya cerrados', color: COLOR.rojo },
    { label: '% de ejecución', valor: String(k.pct || 0) + '%', nota: 'sobre las celdas con marca', color: COLOR.azul },
    /* 📦1199 · El corte: de lo que ya debía estar hecho a esta fecha. */
    { label: 'Cumplimiento a la fecha', valor: a.aplica ? (a.pct + '%') : '—', nota: a.aplica ? ('de ' + a.ejecutadas + ' de ' + a.celdas + ' celdas debidas') : 'todavía no había celdas debidas', color: a.aplica ? COLOR.verde : COLOR.gris },
    { label: 'Actividades', valor: String(k.actividades || 0), nota: (k.conAvance || 0) + ' con avance, ' + (k.soloPendientes || 0) + ' por cumplir, ' + (k.sinProgramar || 0) + ' sin marcar', color: COLOR.gris }
  ];
  indicadores(flujo, linea);
  flujo.y -= 10;

  /* ── 3 · Comportamiento mes a mes ── */
  seccion(flujo, '3 · Comportamiento mes a mes');
  var filasMes = (d.mensual || []).map(function (m) {
    return [m.mes, String(m.e), String(m.p), String(m.pct) + '%'];
  });
  var totE = 0, totP = 0;
  (d.mensual || []).forEach(function (m) { totE += Number(m.e) || 0; totP += Number(m.p) || 0; });
  var totPct = (totE + totP) > 0 ? Math.round(totE / (totE + totP) * 100) : 0;
  /* 📦1199 · El acumulado a la fecha va ANTES del TOTAL (el total del año
     sigue siendo la última fila). */
  if (a.aplica){
    filasMes.push(['ACUMULADO A LA FECHA', String(a.ejecutadas), String(a.pendientes), String(a.pct) + '%']);
  }
  filasMes.push(['TOTAL', String(totE), String(totP), String(totPct) + '%']);
  tabla(flujo, ['Mes', 'Ejecutadas', 'Pendientes', '% ejecución'],
    filasMes, [140, 130, 130, 120]);
  flujo.y -= 12;

  /* ── 4 · Cumplimiento por linea del plan ── */
  seccion(flujo, '4 · Cumplimiento por línea del plan');
  var filasLinea = (d.lineas || []).map(function (l) {
    return [String(l.n), String(l.e), String(l.p), String(l.pct) + '%'];
  });
  if (!filasLinea.length) {
    parrafo(flujo, 'El plan no tiene líneas con celdas marcadas.', 9);
  } else {
    tabla(flujo, ['Línea del plan', 'Ejecutadas', 'Pendientes', '% ejecución'],
      filasLinea, [210, 110, 110, 100]);
  }
  flujo.y -= 12;

  /* ── 5 · Actividades pendientes ── */
  seccion(flujo, '5 · Actividades pendientes');
  var lasPendientes = d.pendientes || [];
  if (!lasPendientes.length) {
    parrafo(flujo, 'No hay actividades pendientes: lo programado esta en marcha o cumplido.', 9.5);
  } else {
    var nAct = lasPendientes.length;
    var nCel = Number(d.pendientesCeldas) || lasPendientes.reduce(function(a, x){ return a + (Number(x.n) || 0); }, 0);
    parrafo(flujo, nAct + (nAct === 1 ? ' actividad pendiente' : ' actividades pendientes') + ' · '
      + nCel + (nCel === 1 ? ' celda por ejecutar' : ' celdas por ejecutar')
      + '. Primero los grupos con meses ya cerrados.', 9);
    /* 📦1187 · Los grupos llegan armados desde la vista; si no llegan, la
       lista se dibuja sola (un solo grupo sin ruta). */
    var losGrupos = (d.grupos && d.grupos.length)
      ? d.grupos
      : [{ ruta: [], items: lasPendientes, nAct: lasPendientes.length, nCeldas: nCel }];
    gruposDePendientes(flujo, losGrupos);
  }
  flujo.y -= 10;

  /* ── 6 · Conclusion ── */
  seccion(flujo, '6 · Conclusión');
  parrafo(flujo, d.conclusion || '', 9.5);
  /* 📦1199 · La NOTA DE CORTE: el PDF dice qué meses cuentan como
     cerrados (la pantalla dice lo mismo: el texto viaja armado). */
  if (d.corte && d.corte.texto){
    flujo.y -= 6;
    parrafo(flujo, d.corte.texto, 8.5);
  }

  pieFinal(doc, fuentes);

  return Buffer.from(await doc.save());
}

module.exports = { construirInformePdf, envolver };
