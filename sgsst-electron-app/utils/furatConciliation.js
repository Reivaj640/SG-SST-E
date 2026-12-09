'use strict';
// =====================================================================
// utils/furatConciliation.js
// 📦1172 — Concilia los FURAT de la carpeta contra el reporte de Colmena.
//
// QUÉ CONTESTA
//   1. ¿Qué PDF tengo que NO está en la ARL?        -> sinRespaldo
//   2. ¿Qué caso tiene la ARL y yo no?              -> sinPdf
//   3. ¿Está el mismo caso con datos distintos?     -> discrepancias
//
// LA LLAVE DE CRUCE
// El número de radicado: la PRIMERA línea del FURAT en PDF (medido en los 28
// FURAT de Aseplus: 28/28 con radicado y 28/28 únicos) y la columna
// "Número del caso radicado" del Excel de Colmena.
//
// REGLA DE ORO (nada se inventa)
// - Si un lado no tiene el dato, NO hay discrepancia: se deja como "sin dato".
//   Un PDF sin radicado no es "un PDF sin respaldo": es un PDF que no se pudo
//   verificar, y va aparte (sinRadicar).
// - Solo se comparan los campos que el owner dejó activos (por defecto la
//   fecha del accidente, que es la misma magnitud en los dos lados). La
//   fecha de EXPEDICIÓN del PDF se muestra como dato, pero no se cruza con la
//   fecha de radicación del Excel: son magnitudes distintas.
//
// Módulo PURO: no depende de Electron ni de la base.
// =====================================================================

/** Campos que el cruce compara por defecto. */
const CAMPOS_POR_DEFECTO = ['fechaAccidente'];

/** Etiquetas legibles de los campos comparados (para la UI). */
var ETIQUETAS = {
    fechaAccidente: 'Fecha del accidente',
    fechaRadicacion: 'Fecha de radicación',
    trabajador: 'Trabajador',
    sede: 'Sede',
    cargo: 'Cargo'
};

/** La llave de cruce: el radicado, solo dígitos. */
function llaveRadicado(valor) {
    if (valor === null || valor === undefined) return null;
    var s = String(valor).trim();
    if (!s) return null;
    if (/^\d+\.0+$/.test(s)) s = s.replace(/\.0+$/, '');
    var solo = s.replace(/\D/g, '');
    return solo || null;
}

/**
 * Compara un campo entre las dos fuentes.
 * @returns {'igual'|'distinto'|'sin-dato'}
 */
function compararCampo(valorPdf, valorExcel) {
    var a = valorPdf === null || valorPdf === undefined ? '' : String(valorPdf).trim();
    var b = valorExcel === null || valorExcel === undefined ? '' : String(valorExcel).trim();
    if (!a || !b) return 'sin-dato';
    return a === b ? 'igual' : 'distinto';
}

/**
 * Concilia.
 *
 * @param {Object} opts
 * @param {Array}  opts.pdfs  - [{ ruta, nombre, radicado, fechaAccidente, fechaExpedicion }]
 * @param {Array}  opts.filas - [{ radicado, fechaAccidente, fechaRadicacion, trabajador, sede, cargo }]
 * @param {Array} [opts.camposComparables] - qué campos se cruzan (por defecto: fechaAccidente)
 * @returns {Object} { resumen, sinRespaldo, sinPdf, discrepancias, sinRadicar, avisos }
 */
function conciliar(opts) {
    opts = opts || {};
    var pdfs = Array.isArray(opts.pdfs) ? opts.pdfs : [];
    var filas = Array.isArray(opts.filas) ? opts.filas : [];
    var campos = Array.isArray(opts.camposComparables) && opts.camposComparables.length
        ? opts.camposComparables.slice()
        : CAMPOS_POR_DEFECTO.slice();

    var avisos = [];

    // ─── Índice del Excel por radicado ───
    var porRadicado = {};
    var ordenFilas = [];
    var duplicadosExcel = [];
    for (var i = 0; i < filas.length; i++) {
        var f = filas[i];
        var clave = llaveRadicado(f.radicado);
        if (!clave) continue;
        if (porRadicado[clave]) {
            duplicadosExcel.push(clave);
            continue;   // la primera fila manda
        }
        porRadicado[clave] = f;
        ordenFilas.push(clave);
    }
    if (duplicadosExcel.length) {
        avisos.push('El Excel de Colmena trae ' + duplicadosExcel.length +
            ' radicado(s) repetido(s) (se toma la primera fila de cada uno)');
    }

    // ─── Índice de los PDF por radicado ───
    var pdfsPorRadicado = {};
    var duplicadosPdf = [];
    var sinRadicar = [];
    for (var j = 0; j < pdfs.length; j++) {
        var p = pdfs[j];
        var rc = llaveRadicado(p.radicado);
        if (!rc) {
            sinRadicar.push({
                ruta: p.ruta || null,
                nombre: p.nombre || null,
                fechaAccidente: p.fechaAccidente || null,
                motivo: p.error && p.error.message ? p.error.message : 'No se pudo leer el radicado del PDF'
            });
            continue;
        }
        p.radicado = rc;
        if (pdfsPorRadicado[rc]) {
            duplicadosPdf.push(rc);
            continue;   // el primer PDF manda
        }
        pdfsPorRadicado[rc] = p;
    }
    if (duplicadosPdf.length) {
        avisos.push('Hay ' + duplicadosPdf.length + ' PDF(s) con el mismo radicado (se toma el primero)');
    }

    // ─── 1 · PDF sin respaldo en la ARL ───
    var sinRespaldo = [];
    for (var k = 0; k < pdfs.length; k++) {
        var pdf = pdfs[k];
        var radicado = pdf.radicado ? llaveRadicado(pdf.radicado) : null;
        if (!radicado) continue;   // ya está en sinRadicar
        if (!porRadicado[radicado]) {
            sinRespaldo.push({
                radicado: radicado,
                ruta: pdf.ruta || null,
                nombre: pdf.nombre || null,
                fechaAccidente: pdf.fechaAccidente || null,
                fechaExpedicion: pdf.fechaExpedicion || null
            });
        }
    }

    // ─── 2 · Casos de la ARL sin PDF en la carpeta ───
    var sinPdf = [];
    for (var m = 0; m < ordenFilas.length; m++) {
        var claveFila = ordenFilas[m];
        if (pdfsPorRadicado[claveFila]) continue;
        var fila = porRadicado[claveFila];
        sinPdf.push({
            radicado: claveFila,
            fechaAccidente: fila.fechaAccidente || null,
            fechaRadicacion: fila.fechaRadicacion || null,
            trabajador: fila.trabajador || null,
            sede: fila.sede || null,
            cargo: fila.cargo || null,
            filaExcel: fila.filaExcel || null
        });
    }

    // ─── 3 · Los que están en los dos lados, con datos que no coinciden ───
    var discrepancias = [];
    var coinciden = 0;
    for (var n = 0; n < ordenFilas.length; n++) {
        var clave = ordenFilas[n];
        var pdf2 = pdfsPorRadicado[clave];
        if (!pdf2) continue;
        coinciden++;
        var fila2 = porRadicado[clave];
        for (var c = 0; c < campos.length; c++) {
            var campo = campos[c];
            var veredicto = compararCampo(pdf2[campo], fila2[campo]);
            if (veredicto !== 'distinto') continue;
            discrepancias.push({
                radicado: clave,
                campo: campo,
                etiqueta: ETIQUETAS[campo] || campo,
                valorPdf: pdf2[campo] || null,
                valorExcel: fila2[campo] || null,
                nombre: pdf2.nombre || null,
                ruta: pdf2.ruta || null,
                trabajador: fila2.trabajador || null,
                sede: fila2.sede || null
            });
        }
    }

    var resumen = {
        pdfTotal: pdfs.length,
        pdfConRadicado: pdfs.length - sinRadicar.length,
        pdfsSinRadicado: sinRadicar.length,
        filasTotal: filas.length,
        filasConRadicado: ordenFilas.length,
        coinciden: coinciden,
        sinRespaldo: sinRespaldo.length,
        sinPdf: sinPdf.length,
        discrepancias: discrepancias.length,
        camposComparados: campos.slice()
    };

    console.log('[FURAT][CONCILIACION] ' + resumen.pdfTotal + ' PDF / ' + resumen.filasConRadicado +
        ' casos de Colmena -> ' + resumen.sinRespaldo + ' sin respaldo, ' + resumen.sinPdf +
        ' sin PDF, ' + resumen.discrepancias + ' discrepancia(s)');

    return {
        resumen: resumen,
        sinRespaldo: sinRespaldo,
        sinPdf: sinPdf,
        discrepancias: discrepancias,
        sinRadicar: sinRadicar,
        avisos: avisos
    };
}

module.exports = {
    conciliar: conciliar,
    compararCampo: compararCampo,
    llaveRadicado: llaveRadicado,
    CAMPOS_POR_DEFECTO: CAMPOS_POR_DEFECTO,
    ETIQUETAS: ETIQUETAS
};
