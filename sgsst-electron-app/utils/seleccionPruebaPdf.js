// utils/seleccionPruebaPdf.js
// 📦1174 · Lee el informe de la prueba psicotecnica (Ancla de Carrera + DISC)
// y devuelve los datos para que el selector los REGISTRE.
//
// Que es y que NO es:
//   - Lee el PDF con el MISMO shim del repo (utils/pdfjs-shim.js -> pdfjs-dist):
//     no agrega ninguna dependencia.
//   - NO decide nada. El informe del proveedor no trae veredicto: la app
//     recibe los datos y la persona decide.
//   - NO inventa: lo que no encuentra queda en null y sale un aviso. Un
//     extractor que "rellena" es un extractor que mete basura en una decision
//     de contratacion.
//
// Usa el MISMO shim de PDF que el resto del main process
// (utils/pdfjs-shim.js -> pdfjs-dist, sin dependencias nuevas).

'use strict';

const fs = require('fs');
const path = require('path');

const { PDFParse } = require('./pdfjs-shim');

// ═══════════════════════════════════════════════════════════════════
// TEXTO
// ═══════════════════════════════════════════════════════════════════

/** Para COMPARAR: sin acentos, sin mayusculas, espacios colapsados. */
function norm(s) {
    return String(s === null || s === undefined ? '' : s)
        .replace(/[\u2018\u2019]/g, "'")
        .replace(/[\u201c\u201d]/g, '"')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
}

/**
 * El PDF trae las letras acentuadas separadas por un espacio ("Dedicaci o n",
 * "trav s"). Para el nombre guardado eso es basura: se junta.
 */
function juntaAcentos(s) {
    return String(s || '')
        .replace(/\s+([\u00e1\u00e9\u00ed\u00f3\u00fa\u00f1\u00c1\u00c9\u00cd\u00d3\u00da\u00d1])/g, '$1')
        .replace(/\s+/g, ' ')
        .trim();
}

// ═══════════════════════════════════════════════════════════════════
// CADA DATO DEL INFORME
// ═══════════════════════════════════════════════════════════════════

// Las 8 anclas del instrumento, con su nombre canonico. El PDF las dibuja
// en dos columnas y parte los nombres ("Dedicaci o n", "Autonom a -
// Independencia"): se comparan contra esta lista para devolver el nombre
// como lo escribe el instrumento, no como lo arma el PDF.
var ANCLAS_CANONICAS = [
    'Servicio-Dedicación',
    'Seguridad-Estabilidad',
    'Puro Reto-Desafíos',
    'Técnico Funcional',
    'Autonomía-Independencia',
    'Estilo de Vida',
    'Dirección General',
    'Creatividad Emprendedora'
];

// Las 6 fases de la carrera que nombra el informe.
var FASES = ['Legado', 'Reposición', 'Cosecha', 'Momentum', 'Promesa', 'Aspiración'];

/** Compara sin acentos, espacios ni guiones: "Dedicaci o n" y "Dedicación"
 *  son la misma etiqueta. */
function cmp(s) {
    return norm(s).replace(/[\s\-_.]/g, '');
}

/** Devuelve el nombre canonico de un ancla, o null si no se reconoce. */
function canonica(nombre) {
    var n = cmp(nombre);
    if (!n) return null;
    for (var i = 0; i < ANCLAS_CANONICAS.length; i++) {
        var c = cmp(ANCLAS_CANONICAS[i]);
        if (n === c) return ANCLAS_CANONICAS[i];
        // El PDF a veces corta el nombre ("Independencia" por
        // "Autonomia-Independencia"): si esta dentro del canonico, es ese.
        if (n.length >= 8 && c.indexOf(n) >= 0) return ANCLAS_CANONICAS[i];
    }
    return null;
}

// El nombre del evaluado: la frase del patron clasico lo trae completo
// ("Garcias Lagares Juan Pablo, su Patron de Perfil Clasico es el ...").
// La portada lo repite dos veces pegado, asi que no sirve.
function leerNombre(plano) {
    var m = /([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(?:\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+){1,3})\s*,\s*su\s+patr[oó]n/i.exec(plano);
    if (m) return juntaAcentos(m[1]);
    // Respaldo: la linea de la portada con el nombre repetido.
    var m2 = /([A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ ]{8,60})\s+[A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ ]{8,60}\s*$/.exec(plano.slice(0, 400));
    if (m2) return juntaAcentos(m2[1].trim());
    return null;
}

// Las 8 anclas con su puntaje y su nivel. La pagina del ranking dibuja el
// nombre y el puntaje en columnas distintas: se emparejan por el orden.
function leerAnclas(plano) {
    // La coma y el nivel pueden venir PARTIDOS por el ruido del grafico
    // ("(4.8;" ... "Alto)"): entre el ; y el nivel se admiten 40 caracteres
    // de ruido, pero el nivel tiene que ser letras.
    var re = /\(\s*(\d+(?:[.,]\d+)?)\s*;[\s\S]{0,40}?([A-Za-z\u00c1\u00c9\u00cd\u00d3\u00da\u00d1a-z\u00e1\u00e9\u00ed\u00f3\u00fa\u00f1]+(?:\s+[A-Za-z\u00c1\u00c9\u00cd\u00d3\u00da\u00d1a-z\u00e1\u00e9\u00ed\u00f3\u00fa\u00f1]+){0,2})\s*\)/g;
    var salida = [];
    var m;
    while ((m = re.exec(plano)) !== null) {
        var antes = plano.slice(Math.max(0, m.index - 260), m.index);
        // El ruido entre el nombre y el puntaje son los numeros del ranking.
        var re2 = /([A-Za-z\u00c1\u00c9\u00cd\u00d3\u00da\u00d1a-z\u00e1\u00e9\u00ed\u00f3\u00fa\u00f1][A-Za-z\u00c1\u00c9\u00cd\u00d3\u00da\u00d1a-z\u00e1\u00e9\u00ed\u00f3\u00fa\u00f1\-]*(?:\s+[A-Za-z\u00c1\u00c9\u00cd\u00d3\u00da\u00d1a-z\u00e1\u00e9\u00ed\u00f3\u00fa\u00f1][A-Za-z\u00c1\u00c9\u00cd\u00d3\u00da\u00d1a-z\u00e1\u00e9\u00ed\u00f3\u00fa\u00f1\-]*){0,2})\s*\.\s*$/;
        var m2 = re2.exec(antes.replace(/[\d\s]+$/, ''));
        if (!m2) continue;
        var puntaje = parseFloat(String(m[1]).replace(',', '.'));
        if (isNaN(puntaje)) continue;
        var bruto = juntaAcentos(m2[1]);
        var canon = canonica(bruto);
        salida.push({
            nombre: canon || bruto,
            puntaje: puntaje,
            nivel: juntaAcentos(m[2]),
            reconocido: !!canon
        });
        if (salida.length >= 8) break;
    }
    return salida;
}

// Las 4 dimensiones con los 3 perfiles (personal, laboral, combinado).
function leerDisc(plano) {
    var dims = [
        { clave: 'd', nombre: 'Dominancia' },
        { clave: 'i', nombre: 'Influencia' },
        { clave: 's', nombre: 'Serenidad' },
        { clave: 'c', nombre: 'Cumplimiento' }
    ];
    var salida = {};
    dims.forEach(function (d) {
        var re = new RegExp(d.nombre + '\\s*\\(\\s*([DISC])\\s*\\)\\s*' +
            'Personal:\\s*(\\d+)\\s*\\(([^)]+)\\)\\s*-\\s*' +
            'Laboral:\\s*(\\d+)\\s*\\(([^)]+)\\)\\s*-\\s*' +
            'Combinado:\\s*(\\d+)\\s*\\(([^)]+)\\)', 'i');
        var m = re.exec(plano);
        if (!m) return;
        salida[d.clave] = {
            personal: { valor: parseInt(m[2], 10), nivel: juntaAcentos(m[3]) },
            laboral: { valor: parseInt(m[4], 10), nivel: juntaAcentos(m[5]) },
            combinado: { valor: parseInt(m[6], 10), nivel: juntaAcentos(m[7]) }
        };
    });
    return salida;
}

// "son: Estable (S), Cumplimiento (C)" -> las dimensiones dominantes.
function leerDominantes(plano) {
    // Se ancla en "más altas" y se busca el "son:" que sigue (la frase es
    // "las dimensiones más altas ... son: Estable (S), Cumplimiento (C)").
    // El proveedor escribe "dimensións", asi que el ancla NO es esa palabra.
    var reAlta = /m[aá]s\s+altas/i;
    var mAlta = reAlta.exec(plano);
    var trozo = null;
    while (mAlta) {
        var j = plano.indexOf('son:', mAlta.index);
        if (j >= 0 && j - mAlta.index < 400) {
            // 90 caracteres: alcanza para las dos dimensiones y NO se
            // lleva la dimension siguiente (que viene con su '(D)').
            trozo = plano.slice(j + 4, j + 4 + 90);
            break;
        }
        mAlta = reAlta.exec(plano);
    }
    if (!trozo) return null;
    var pares = [];
    var vistas = {};
    var re = /([A-Za-z\u00c1\u00c9\u00cd\u00d3\u00da\u00d1a-z\u00e1\u00e9\u00ed\u00f3\u00fa\u00f1]+)\s*\(\s*([DISC])\s*\)/g;
    var p;
    while ((p = re.exec(trozo)) !== null) {
        var letra = p[2].toUpperCase();
        // La seccion repite el titulo de cada dimension: una letra se
        // cuenta UNA vez.
        if (vistas[letra]) continue;
        vistas[letra] = true;
        pares.push({ nombre: juntaAcentos(p[1]), letra: letra });
        if (pares.length >= 4) break;
    }
    if (!pares.length) return null;
    return {
        letras: pares.map(function (x) { return x.letra; }),
        nombres: pares.map(function (x) { return x.nombre; }),
        texto: pares.map(function (x) { return x.letra; }).join(', ')
    };
}

// "su Patron de Perfil Clasico es el Patron de Perfeccionista".
function leerPatron(plano) {
    var m = /su\s+patr[oó]n\s+de\s+perfil\s+cl[aá]sico\s+es\s+el\s+patr[oó]n\s+de\s+([A-Za-z\u00c1\u00c9\u00cd\u00d3\u00da\u00d1a-z\u00e1\u00e9\u00ed\u00f3\u00fa\u00f1 ]{3,40}?)\s*[,\.]/i.exec(plano);
    if (!m) return null;
    return juntaAcentos(m[1]);
}

// "Experiencia: 6 anios" y la fase de la carrera.
function leerExperiencia(plano) {
    var m = /experiencia\s*:\s*(\d+)\s*a[nñ]os?/i.exec(plano);
    return m ? (m[1] + ' años') : null;
}

function leerFase(plano) {
    // El PDF dibuja la fase del evaluado y la TABLA de fases en dos
    // columnas: el texto sale mezclado ("la fase de Legado Aspiración").
    // La descripcion de la fase del evaluado empieza con "Caracterizada",
    // y su nombre es la ULTIMA fase que aparece antes de esa palabra.
    // El informe escribe "Characterizada" (con h) y el resto del texto
    // "caracterizada": se aceptan las dos.
    var i = plano.search(/c[h]?aracterizada/i);
    if (i < 0) return null;
    var ventana = plano.slice(Math.max(0, i - 220), i);
    // La ventana se compara SIN acentos: las fases del informe los traen
    // ("Aspiración") y cmp() los quita.
    var wn = ventana.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    var mejor = -1;
    var nombre = null;
    for (var k = 0; k < FASES.length; k++) {
        var p = wn.lastIndexOf(cmp(FASES[k]));
        if (p > mejor) { mejor = p; nombre = FASES[k]; }
    }
    return mejor < 0 ? null : nombre;
}

// El nombre del proveedor: el informe puede traer Ancla de Carrera, DISC o
// los dos. No se inventa: se lee lo que el documento dice.
function leerProveedor(plano) {
    var partes = [];
    if (/ancla\s+de\s+carrera/i.test(plano)) partes.push('Ancla de Carrera');
    if (/\bdisc\b/i.test(plano)) partes.push('DISC');
    return partes.length ? partes.join(' + ') : null;
}

// ═══════════════════════════════════════════════════════════════════
// LA LECTURA
// ═══════════════════════════════════════════════════════════════════

/**
 * Analiza el TEXTO de un informe. Es el nucleo: lo usan tanto la lectura
 * por ruta como la que llega por bytes desde el dropzone.
 * @param {string} texto
 * @returns {{success: boolean, datos: object, avisos: string[]}}
 */
function analizarTexto(texto) {
    var plano = String(texto || '').replace(/\s+/g, ' ');
    var avisos = [];

    var nombre = leerNombre(plano);
    var anclas = leerAnclas(plano);
    var disc = leerDisc(plano);
    var dominantes = leerDominantes(plano);
    var patron = leerPatron(plano);
    var experiencia = leerExperiencia(plano);
    var fase = leerFase(plano);
    var proveedor = leerProveedor(plano);

    if (!nombre) avisos.push('No se encontró el nombre del evaluado en el informe.');
    if (!anclas.length) avisos.push('No se encontró el ranking de anclas de carrera.');
    if (!Object.keys(disc).length) avisos.push('No se encontraron los puntajes DISC.');
    if (!dominantes) avisos.push('No se encontraron las dimensiones dominantes.');
    if (!patron) avisos.push('No se encontró el patrón de perfil clásico.');

    return {
        success: true,
        datos: {
            nombre: nombre,
            proveedor: proveedor,
            anclas: anclas,
            dominantes: dominantes ? dominantes.texto : null,
            dominantesNombres: dominantes ? dominantes.nombres : null,
            patron: patron,
            experiencia: experiencia,
            fase: fase,
            disc: disc
        },
        avisos: avisos
    };
}

/**
 * Extrae los datos del informe desde un Buffer (el dropzone del renderer
 * manda los bytes: no hace falta tocar el disco).
 * @param {Buffer|Uint8Array} buffer
 * @returns {Promise<{success: boolean, datos: object, avisos: string[], error?: object}>}
 */
async function extraerPruebaPsicoBuffer(buffer) {
    if (!buffer || !buffer.length) {
        return { success: false, error: { code: 'MISSING_FILE', message: 'El archivo del informe está vacío.' } };
    }
    var texto = '';
    try {
        // pdfjs rechaza un Buffer ("provide binary data as Uint8Array"):
        // se copia a un Uint8Array de verdad.
        var data = new Uint8Array(buffer.length);
        data.set(buffer);
        var parser = new PDFParse(data);
        var res = await parser.getText();
        texto = String(res.text || '');
    } catch (e) {
        return { success: false, error: { code: 'PDF_FAILED', message: 'No se pudo leer el PDF: ' + e.message } };
    }
    if (!texto.trim()) {
        return { success: false, error: { code: 'PDF_EMPTY', message: 'El PDF no tiene texto legible.' } };
    }
    return analizarTexto(texto);
}

/**
 * Extrae los datos del informe.
 * @param {string} filePath  ruta del PDF
 * @returns {Promise<{success: boolean, datos: object, avisos: string[], error?: object}>}
 */
async function extraerPruebaPsico(filePath) {
    if (!filePath) {
        return { success: false, error: { code: 'MISSING_PATH', message: 'Falta el archivo del informe.' } };
    }
    if (!fs.existsSync(filePath)) {
        return { success: false, error: { code: 'NOT_FOUND', message: 'El archivo no existe.' } };
    }
    if (path.extname(filePath).toLowerCase() !== '.pdf') {
        return { success: false, error: { code: 'NOT_PDF', message: 'Solo se puede leer un informe en PDF.' } };
    }

    var buf = null;
    try {
        buf = fs.readFileSync(filePath);
    } catch (e) {
        return { success: false, error: { code: 'NOT_FOUND', message: 'No se pudo leer el archivo.' } };
    }
    return extraerPruebaPsicoBuffer(buf);
}

module.exports = {
    extraerPruebaPsico: extraerPruebaPsico,
    extraerPruebaPsicoBuffer: extraerPruebaPsicoBuffer,
    analizarTexto: analizarTexto,
    leerNombre: leerNombre,
    leerAnclas: leerAnclas,
    leerDisc: leerDisc,
    leerDominantes: leerDominantes,
    leerPatron: leerPatron,
    leerExperiencia: leerExperiencia,
    leerFase: leerFase,
    leerProveedor: leerProveedor,
    juntaAcentos: juntaAcentos,
    norm: norm
};
