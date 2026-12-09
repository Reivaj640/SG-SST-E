// utils/furatExtractor.js
// 📦1170 — Lee el PDF del FURAT (Formato Único de Reporte de Accidente de Trabajo,
// formulario de Colmena Seguros) y saca la metadata que el módulo 3.2.1 ya entiende.
//
// REGLA DE ORO: no se inventa nada. Cada campo sale de una línea del PDF; si el
// campo no está en el formulario, se devuelve null y la UI lo deja en
// "— Sin especificar —". El owner revisa y guarda (nada se guarda solo).
//
// Mapeos (decididos por el owner el 7-dic-2026):
//   - TIPO = el MECANISMO del accidente (caída, golpe, esfuerzo, exposición, ...).
//     La clasificación oficial ("Propios del trabajo" / "Deportivo" / ...) NO se guarda.
//   - GRAVEDAD = la LESIÓN mapeada a leve/moderado/grave, y MORTAL si el accidente
//     generó muerte.
//     Cuando una etiqueta de lesión menciona dos grupos a la vez
//     (ej. "GOLPE O CONTUSION O APLASTAMIENTO") gana el PRIMER grupo de
//     SEVERIDAD_GRUPOS (leve → moderado → grave). Cambiar ese orden cambia el
//     criterio de toda la tabla de gravedad.
//
// Usa el MISMO shim de PDF que el resto del main process
// (utils/pdfjs-shim.js → pdfjs-dist, sin dependencias nuevas).

const fs = require('fs');
const fssync = require('fs');
const path = require('path');

const { PDFParse } = require('./pdfjs-shim');

// ═══════════════════════════════════════════════════════════════
// Texto
// ═══════════════════════════════════════════════════════════════

/** Normaliza para COMPARAR etiquetas: sin acentos, minúsculas, comillas rectas. */
function norm(s) {
    return String(s === null || s === undefined ? '' : s)
        .replace(/[\u2018\u2019]/g, "'")
        .replace(/[\u201c\u201d]/g, '"')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
}

/**
 * Inicios de línea que son ETIQUETA del formulario (no un valor).
 * Sirve para no leer como "valor" la etiqueta siguiente cuando el campo
 * del PDF quedó sin marcar.
 */
const ETIQUETA_INICIOS = [
    'tipo de', 'nombre', 'identificacion', 'direccion', 'departamento', 'municipio',
    'zona', 'cargo', 'ocupacion', 'fecha', 'jornada', 'tiempo laborado',
    'centro donde labora', 'actividad economica', 'parte del cuerpo',
    'agente del accidente', 'mecanismo o forma', 'observaciones', 'personas que',
    'persona responsable', 'el accidente genero', 'lugar donde ocurrio',
    'sitio de ocurrencia', 'eps a la que', 'afp a la que', 'todos los derechos',
    'el presente documento', 'primer apellido', 'nombres', 'telefono', 'fax'
];

function esEtiqueta(linea) {
    var n = norm(linea);
    return ETIQUETA_INICIOS.some(function (p) { return n.indexOf(p) === 0; });
}

/** Líneas que cortan el bloque de texto libre (descripción). */
const CORTES = [
    'reportado por', 'personas que presencieron', 'persona responsable del informe',
    'nombre identificacion cargo', 'fecha de diligenciamiento', 'el presente documento'
];

/** Pies de página que se repiten entre páginas: se SALTAN, no cortan el bloque. */
const PIES = ['todos los derechos reservados', 'colmena seguros'];

/**
 * Lee el valor de un campo: la línea siguiente a la etiqueta.
 * Si la línea siguiente es otra etiqueta (campo sin marcar), devuelve null.
 */
function leerValor(lineas, etiqueta, maxLen) {
    var et = norm(etiqueta);
    for (var i = 0; i < lineas.length; i++) {
        if (norm(lineas[i]).indexOf(et) === -1) continue;
        for (var k = i + 1; k < lineas.length && k <= i + 3; k++) {
            var v = (lineas[k] || '').trim();
            if (!v) continue;
            if (esEtiqueta(v)) return null;
            if (v.length > (maxLen || 90)) return null;
            return v;
        }
        return null;
    }
    return null;
}

/** Lee un bloque de texto libre (las Observaciones), cortando en las marcas conocidas. */
function leerBloque(lineas, etiqueta, maxLineas) {
    var et = norm(etiqueta);
    for (var i = 0; i < lineas.length; i++) {
        if (norm(lineas[i]).indexOf(et) === -1) continue;
        var out = [];
        for (var k = i + 1; k < lineas.length; k++) {
            var v = (lineas[k] || '').trim();
            if (!v) { if (out.length) break; continue; }
            var n = norm(v);
            // Pie de página repetido: se salta (el texto sigue en la página siguiente).
            if (PIES.some(function (c) { return n.indexOf(c) !== -1; })) continue;
            if (CORTES.some(function (c) { return n.indexOf(c) !== -1; })) break;
            if (/^(cargo|tel\.)\s*[:.]/.test(n)) break;
            out.push(v);
            if (out.length >= (maxLineas || 6)) break;
        }
        return out.join(' ').trim() || null;
    }
    return null;
}

/** "22/01/2018 7:40:00 AM" → "2018-01-22" (ISO, el formato que usa el <input type="date">). */
function leerFecha(lineas) {
    var v = leerValor(lineas, 'fecha y hora del accidente', 40);
    if (!v) return null;
    var m = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(v);
    if (!m) return null;
    var dia = m[1].length < 2 ? '0' + m[1] : m[1];
    var mes = m[2].length < 2 ? '0' + m[2] : m[2];
    var anio = m[3];
    if (Number(mes) < 1 || Number(mes) > 12) return null;
    return anio + '-' + mes + '-' + dia;
}

/** "¿El accidente generó muerte?" → true/false (null si el PDF no lo dice). */
function leerMuerte(lineas) {
    var v = leerValor(lineas, 'genero muerte', 20);
    if (!v) return null;
    var n = norm(v);
    if (n === 'si' || n.indexOf('si ') === 0) return true;
    if (n === 'no' || n.indexOf('no ') === 0) return false;
    return null;
}

/** "Reportado por: yocaris zapata / enfermera" → el nombre. */
function leerReportadoPor(lineas) {
    for (var i = 0; i < lineas.length; i++) {
        var m = /reportado\s+por\s*:\s*(.+)/i.exec(lineas[i]);
        if (m && m[1]) return m[1].trim();
    }
    return null;
}

// ═══════════════════════════════════════════════════════════════
// Mapeo MECANISMO → Tipo de accidente (los que la UI ya traduce)
// ═══════════════════════════════════════════════════════════════
// El orden importa: gana la PRIMERA regla que matchea.
// "CAIDA DE OBJETOS" → golpe (es un impacto, no una caída de persona).

const TIPO_REGLAS = [
    { tipo: 'esfuerzo',      claves: ['sobreesfuerzo', 'esfuerzo', 'carga fisica', 'postura'] },
    { tipo: 'atrapamiento',  claves: ['atrap', 'aplastam', 'prens', 'molde', 'encoj'] },
    { tipo: 'corte',         claves: ['corte', 'cortad', 'cuchill', 'amolad', 'herida por'] },
    { tipo: 'quemadura',     claves: ['quemad', 'incendio', 'fuego', 'chamBron', 'superficie caliente'] },
    { tipo: 'exposicion',    claves: ['exposic', 'toxic', 'radiac', 'quimic', 'electri'] },
    { tipo: 'golpe',         claves: ['pisadas', 'choques', 'golpes', 'caida de objetos', 'impacto', 'contacto', 'contusion'] },
    { tipo: 'caida',         claves: ['caida de personas', 'caida', 'resbalon', 'deslizamiento', 'escalera', 'escalon'] }
];

/** Mapea el mecanismo del PDF al tipo que ya usa la UI. */
function mapearTipo(mecanismo) {
    if (!mecanismo) return null;
    var n = norm(mecanismo);
    for (var i = 0; i < TIPO_REGLAS.length; i++) {
        for (var k = 0; k < TIPO_REGLAS[i].claves.length; k++) {
            if (n.indexOf(TIPO_REGLAS[i].claves[k]) !== -1) return TIPO_REGLAS[i].tipo;
        }
    }
    return 'otro';
}

// ═══════════════════════════════════════════════════════════════
// Mapeo LESIÓN → Gravedad (leve / moderado / grave / mortal)
// ═══════════════════════════════════════════════════════════════
// El orden de los grupos es el del owner: leve → moderado → grave.
// Si una etiqueta menciona dos grupos, gana el primero de la lista.

const SEVERIDAD_GRUPOS = [
    {
        nivel: 'leve',
        claves: ['golpe', 'contusion', 'torcedura', 'esguince', 'desgarro',
                 'efecto del clima', 'efecto del tiempo', 'trauma superficial']
    },
    {
        nivel: 'moderado',
        claves: ['herida', 'quemadura', 'exposicion', 'aplastamiento',
                 'electri', 'particula', 'proyeccion', 'otro']
    },
    {
        nivel: 'grave',
        claves: ['fractura', 'luxacion', 'conmocion', 'trauma interno',
                 'tendon', 'amputacion']
    }
];

/** Mapea la lesión del PDF a la gravedad de la UI. */
function mapearGravedad(lesion, generoMuerte) {
    if (generoMuerte === true) return 'mortal';
    if (!lesion) return null;
    var n = norm(lesion);
    for (var i = 0; i < SEVERIDAD_GRUPOS.length; i++) {
        for (var k = 0; k < SEVERIDAD_GRUPOS[i].claves.length; k++) {
            if (n.indexOf(SEVERIDAD_GRUPOS[i].claves[k]) !== -1) return SEVERIDAD_GRUPOS[i].nivel;
        }
    }
    return null;
}

// ═══════════════════════════════════════════════════════════════
// Extracción
// ═══════════════════════════════════════════════════════════════

/**
 * Extrae la metadata de un FURAT en PDF.
 *
 * @param {string} filePath - ruta absoluta del PDF
 * @returns {Promise<{success: boolean, metadata?: Object, raw?: Object, error?: Object}>}
 */
async function extractFuratMetadata(filePath) {
    try {
        if (!filePath) {
            return { success: false, error: { code: 'MISSING_PATH', message: 'Falta la ruta del archivo' } };
        }
        if (!fssync.existsSync(filePath)) {
            return { success: false, error: { code: 'NOT_FOUND', message: 'El archivo no existe: ' + filePath } };
        }
        if (path.extname(filePath).toLowerCase() !== '.pdf') {
            return { success: false, error: { code: 'NOT_PDF', message: 'Solo se puede leer un FURAT en PDF' } };
        }

        var data = new Uint8Array(await fs.promises.readFile(filePath));
        var parser = new PDFParse(data);
        var res = await parser.getText();
        var lineas = String(res.text || '').split('\n').map(function (l) { return l.trim(); });

        var fecha = leerFecha(lineas);
        var muerte = leerMuerte(lineas);
        var lesion = leerValor(lineas, 'tipo de lesion', 90);
        var mecanismo = leerValor(lineas, 'mecanismo o forma del accidente', 90);
        var sitio = leerValor(lineas, 'sitio de ocurrencia', 90);
        var observaciones = leerBloque(lineas, 'observaciones', 6);
        var reportadoPor = leerReportadoPor(lineas);

        var metadata = {
            accidentDate: fecha,
            accidentType: mapearTipo(mecanismo),
            severity: mapearGravedad(lesion, muerte),
            area: sitio,
            description: observaciones,
            reportedBy: reportadoPor
        };

        // Lo que se leyó tal cual del PDF (para depurar y para que el owner
        // pueda ver de dónde salió cada dato).
        var raw = {
            fechaAccidente: leerValor(lineas, 'fecha y hora del accidente', 40),
            tipoAccidenteOficial: leerValor(lineas, 'tipo de accidente', 90),
            generoMuerte: muerte,
            lesion: lesion,
            mecanismo: mecanismo,
            sitio: sitio,
            observaciones: observaciones,
            reportadoPor: reportadoPor,
            paginas: res.total
        };

        console.log('[FURAT][EXTRACT] ' + path.basename(filePath) + ' → ' +
            (metadata.accidentDate || 'sin fecha') + ' / ' +
            (metadata.accidentType || 'sin tipo') + ' / ' +
            (metadata.severity || 'sin gravedad'));

        return { success: true, metadata: metadata, raw: raw };
    } catch (e) {
        console.error('[FURAT][EXTRACT] Error:', e);
        return { success: false, error: { code: 'EXTRACT_FAILED', message: e.message } };
    }
}

// ═══════════════════════════════════════════════════════════════
// 📦1172 — LA LLAVE DE CRUCE: el radicado y la fecha de expedicion
// ═══════════════════════════════════════════════════════════════

/**
 * El numero de radicado es la PRIMERA linea con texto del FURAT (medido el
 * 7-dic-2026 en los 28 FURAT de Aseplus: 28/28 con radicado y 28/28 unicos).
 * Si esa linea no es un numero, NO se busca mas abajo: se devuelve null
 * (no se inventa un radicado).
 */
function leerRadicado(lineas) {
    if (!lineas || !lineas.length) return null;
    for (var i = 0; i < lineas.length; i++) {
        var v = (lineas[i] || '').trim();
        if (!v) continue;              // la primera linea CON TEXTO manda
        return /^\d{5,12}$/.test(v) ? v : null;
    }
    return null;
}

/**
 * El pie del formulario: "expedido desde el portal de Internet de Colmena
 * Seguros, el dia 6/18/2019 11:12:40 AM".
 * Se devuelve el TEXTO TAL CUAL: el PDF no dice si la fecha es dia/mes o
 * mes/dia, y adivinarlo seria inventar. La fecha de expedicion NO se cruza
 * con la fecha de radicacion del Excel: son magnitudes distintas.
 */
function leerFechaExpedicion(lineas) {
    for (var i = 0; i < lineas.length; i++) {
        var linea = lineas[i] || '';
        var m = /expedido desde el portal de Internet de Colmena Seguros\s*,?\s*el d[ií]a\s*([\d/]+)\s+([\d:]+\s*[AP]M)/i.exec(linea);
        if (m) return m[1] + ' ' + m[2];
    }
    return null;
}

/**
 * 📦1172 — La identidad del caso: el radicado (la llave de cruce con el
 * Excel de Colmena) y la fecha del accidente.
 * Es una lectura APARTE del metadata porque el radicado NO se guarda en la
 * base: la conciliacion se arma en vivo, sin escribir nada.
 *
 * @param {string} filePath - ruta absoluta del PDF
 * @returns {Promise<{success: boolean, radicado?: string, fechaAccidente?: string, fechaExpedicion?: string, error?: Object}>}
 */
async function extractFuratCase(filePath) {
    try {
        if (!filePath) {
            return { success: false, error: { code: 'MISSING_PATH', message: 'Falta la ruta del archivo' } };
        }
        if (!fssync.existsSync(filePath)) {
            return { success: false, error: { code: 'NOT_FOUND', message: 'El archivo no existe: ' + filePath } };
        }
        if (path.extname(filePath).toLowerCase() !== '.pdf') {
            return { success: false, error: { code: 'NOT_PDF', message: 'Solo se puede leer un FURAT en PDF' } };
        }

        var data = new Uint8Array(await fs.promises.readFile(filePath));
        var parser = new PDFParse(data);
        var res = await parser.getText();
        var lineas = String(res.text || '').split('\n').map(function (l) { return l.trim(); });

        return {
            success: true,
            radicado: leerRadicado(lineas),
            fechaAccidente: leerFecha(lineas),
            fechaExpedicion: leerFechaExpedicion(lineas)
        };
    } catch (e) {
        console.error('[FURAT][CASE] Error:', e);
        return { success: false, error: { code: 'CASE_FAILED', message: e.message } };
    }
}

module.exports = {
    extractFuratMetadata,
    extractFuratCase,
    // helpers para los tests
    _internal: {
        norm: norm,
        esEtiqueta: esEtiqueta,
        leerValor: leerValor,
        leerBloque: leerBloque,
        leerFecha: leerFecha,
        leerMuerte: leerMuerte,
        leerReportadoPor: leerReportadoPor,
        leerRadicado: leerRadicado,
        leerFechaExpedicion: leerFechaExpedicion,
        mapearTipo: mapearTipo,
        mapearGravedad: mapearGravedad,
        TIPO_REGLAS: TIPO_REGLAS,
        SEVERIDAD_GRUPOS: SEVERIDAD_GRUPOS
    }
};
