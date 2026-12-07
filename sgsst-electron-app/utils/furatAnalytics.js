// utils/furatAnalytics.js
// 📦1171 — La sección "Análisis" del 3.2.1 se llena con los datos de los FURAT.
//
// ANTES (📦659): el Análisis se armaba SOLO con las filas de la tabla
// `furat_metadata`, o sea los FURAT que habían pasado por el formulario de
// subida de la app. Los 28 FURAT del cliente son anteriores a la app → tabla
// vacía → las 4 gráficas de abajo decían "Sin datos" mientras la Biblioteca
// mostraba los 28 archivos.
//
// AHORA: el Análisis se arma con DOS fuentes:
//   1. la metadata GUARDADA (la tabla `furat_metadata`): manda SIEMPRE,
//      porque es la que el owner revisó y guardó a mano;
//   2. la metadata LEÍDA del PDF (utils/furatExtractor.js): la que sale del
//      propio formulario de Colmena que el owner ya tenía en el disco.
//
// La fuente 2 es una LECTURA, no una escritura: leer un PDF no guarda nada
// en la base (el owner sigue revisando y guardando desde el modal). Por eso
// acá no se toca la base de datos: este módulo solo arma el análisis.
//
// La lectura de los 28 PDF del cliente se midió en ~1 s (33 ms por archivo),
// así que se hace UNA vez y se cachea en memoria por (ruta + mtime): la
// segunda llamada es instantánea y un PDF editado se vuelve a leer.

'use strict';

const fs = require('fs');

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

// Tope del cache en memoria (el caso real son 28-60 archivos por empresa).
const MAX_CACHE = 400;

// Cache: ruta normalizada → { stamp, metadata }
var _cache = new Map();

/** Normaliza una ruta para comparar: sin distinction de mayúsculas y con '/' */
function normalizePath(p) {
    return String(p === null || p === undefined ? '' : p).replace(/\\/g, '/').toLowerCase();
}

/** Huella del archivo: si cambia el mtime o el tamaño, hay que releerlo. */
function stampOf(filePath) {
    try {
        var st = fs.statSync(filePath);
        return String(st.mtimeMs) + ':' + String(st.size);
    } catch (e) {
        return null;
    }
}

/** Vacía el cache (lo usan los tests). */
function clearCache() {
    _cache.clear();
}

/** Cuántas entradas tiene el cache (lo usan los tests). */
function cacheSize() {
    return _cache.size;
}

/**
 * Lee la metadata de una lista de PDF usando el extractor inyectado.
 * El extractor se INYECTA para que este módulo no dependa de pdfjs y los
 * tests puedan correr sin el PDF de verdad.
 *
 * @param {string[]} filePaths
 * @param {{extractor: function(string): Promise<Object>}} opts
 * @returns {Promise<{map: Object, stats: Object}>}
 */
async function extractAll(filePaths, opts) {
    opts = opts || {};
    var extractor = opts.extractor;
    if (typeof extractor !== 'function') {
        throw new Error('extractAll necesita un extractor');
    }
    var map = Object.create(null);
    var stats = { total: 0, leidos: 0, desdeCache: 0, fallidos: 0 };
    var lista = Array.isArray(filePaths) ? filePaths.filter(function (p) { return !!p; }) : [];

    for (var i = 0; i < lista.length; i++) {
        var p = lista[i];
        var key = normalizePath(p);
        stats.total++;
        if (Object.prototype.hasOwnProperty.call(map, key)) continue;   // duplicado

        var stamp = stampOf(p);
        var hit = _cache.get(key);
        if (hit && stamp && hit.stamp === stamp) {
            map[key] = hit.metadata;
            stats.desdeCache++;
            continue;
        }

        var res = null;
        try {
            res = await extractor(p);
        } catch (e) {
            res = null;
        }
        var meta = (res && res.success && res.metadata) ? res.metadata : null;
        if (!meta) {
            stats.fallidos++;
            continue;
        }
        map[key] = meta;
        stats.leidos++;
        if (stamp) {
            _cache.set(key, { stamp: stamp, metadata: meta });
            while (_cache.size > MAX_CACHE) {
                var primera = _cache.keys().next().value;
                _cache.delete(primera);
            }
        }
    }
    return { map: map, stats: stats };
}

/**
 * Arma la lista de registros del análisis: un renglón por FURAT.
 * Para cada archivo: si hay ficha GUARDADA, esa gana; si no, la LEÍDA del PDF.
 *
 * @param {string[]} filePaths - los FURAT del módulo (los que se escaneó en disco)
 * @param {Object[]} savedRows - filas de `furat_metadata`
 * @param {Object} extracted - mapa ruta normalizada → metadata leída
 * @returns {Object[]}
 */
function buildRecords(filePaths, savedRows, extracted) {
    var guardados = Object.create(null);
    (savedRows || []).forEach(function (r) {
        if (r && r.file_path) guardados[normalizePath(r.file_path)] = r;
    });
    var leidos = extracted || Object.create(null);

    var recs = [];
    var vistos = Object.create(null);
    (Array.isArray(filePaths) ? filePaths : []).forEach(function (p) {
        if (!p) return;
        var key = normalizePath(p);
        if (vistos[key]) return;
        vistos[key] = true;

        var g = guardados[key];
        if (g) {
            recs.push({
                path: p,
                source: 'guardada',
                accidentDate: g.accident_date || null,
                accidentType: g.accident_type || null,
                severity: g.severity || null,
                area: g.area || null,
                description: g.description || null,
                reportedBy: g.reported_by || null
            });
            return;
        }
        var e = leidos[key];
        if (e) {
            recs.push({
                path: p,
                source: 'leida',
                accidentDate: e.accidentDate || null,
                accidentType: e.accidentType || null,
                severity: e.severity || null,
                area: e.area || null,
                description: e.description || null,
                reportedBy: e.reportedBy || null
            });
        }
    });
    return recs;
}

/**
 * Agrega los registros en las 4 distribuciones de las gráficas.
 * Cada dimensión se cuenta por separado: un FURAT sin gravedad igual cuenta
 * en "Por tipo" (no se pierde por un dato que falta).
 *
 * @param {Object[]} records
 * @returns {Object} el objeto de analytics que consume el visor
 */
function aggregate(records) {
    var byYear = {};
    var byType = {};
    var bySeverity = {};
    var byAreaMap = Object.create(null);
    var monthlyMap = Object.create(null);
    var conAlgunDato = 0;
    var completos = 0;
    var fuentes = { guardadas: 0, leidas: 0 };

    (records || []).forEach(function (r) {
        if (!r) return;
        if (r.source === 'guardada') fuentes.guardadas++;
        else fuentes.leidas++;

        if (r.accidentDate || r.accidentType || r.severity) conAlgunDato++;
        if (r.accidentDate && r.accidentType && r.severity) completos++;

        if (r.accidentDate) {
            var iso = String(r.accidentDate);
            var ym = iso.substring(0, 7);
            if (/^\d{4}-\d{2}$/.test(ym)) monthlyMap[ym] = (monthlyMap[ym] || 0) + 1;
            var y = iso.substring(0, 4);
            if (/^\d{4}$/.test(y)) byYear[y] = (byYear[y] || 0) + 1;
        }
        if (r.accidentType) {
            byType[r.accidentType] = (byType[r.accidentType] || 0) + 1;
        }
        if (r.severity) {
            bySeverity[r.severity] = (bySeverity[r.severity] || 0) + 1;
        }
        if (r.area && String(r.area).trim()) {
            // El área se agrupa por clave (sin tildes, sin dobles espacios, sin
            // distinguir mayúsculas) pero se MUESTRA como venía en el PDF.
            var txt = String(r.area).trim().replace(/\s+/g, ' ');
            var key = txt.toUpperCase();
            if (!byAreaMap[key]) byAreaMap[key] = { label: txt, count: 0 };
            byAreaMap[key].count++;
        }
    });

    var byArea = Object.keys(byAreaMap)
        .map(function (k) { return { area: byAreaMap[k].label, count: byAreaMap[k].count }; })
        .sort(function (a, b) { return b.count - a.count; })
        .slice(0, 10);

    // Tendencia: los últimos 12 meses CALENDARIO (los que no tienen dato van en 0).
    var monthlyTrend = [];
    var now = new Date();
    for (var i = 11; i >= 0; i--) {
        var d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        var key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
        monthlyTrend.push({
            year: d.getFullYear(),
            month: d.getMonth() + 1,
            label: MESES[d.getMonth()] + ' ' + String(d.getFullYear()).slice(2),
            key: key,
            count: monthlyMap[key] || 0
        });
    }

    return {
        total: (records || []).length,
        withMetadata: completos,        // los que tienen fecha + tipo + gravedad
        withAnyData: conAlgunDato,       // los que tienen al menos un dato
        byYear: byYear,
        byType: byType,
        bySeverity: bySeverity,
        byArea: byArea,
        monthlyTrend: monthlyTrend,
        sources: fuentes
    };
}

module.exports = {
    normalizePath,
    stampOf,
    clearCache,
    cacheSize,
    extractAll,
    buildRecords,
    aggregate,
    MESES,
    MAX_CACHE
};
