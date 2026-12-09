'use strict';
// =====================================================================
// utils/colmenaExcel.js
// 📦1172 — Lector del Excel que exporta la Oficina Virtual de Colmena Seguros.
//
// QUÉ ES ESTE ARCHIVO
// El 3.2.1 guarda los FURAT (PDF) que la empresa radicó. Para saber si esos
// casos existen de verdad en la ARL hay que compararlos con el reporte que
// Colmena exports desde la Oficina Virtual:
//   Reportes -> Accidentalidad - Enfermedad Laboral ->
//   "Eventos Accidente y Enfermedad Laboral por Empresa" -> Exportar Reporte -> Excel
//
// REGLA DE ORO (nada se inventa)
// Las columnas se buscan POR NOMBRE (encabezado normalizado + alias), nunca
// por posición: el export de Colmena puede cambiar de orden o traer columnas
// de más. Si una columna no se reconoce, se reporta como AVISO y la fila se
// guarda con lo que sí se entendió — no se adivina el resto.
//
// Módulo PURO: no depende de Electron ni de la base (igual que
// utils/ausentismo-import.js). Se puede correr con node pelado y probar en
// aislamiento.
// =====================================================================

const XLSX = require('xlsx');
const fs = require('fs');

// ─── Normalización de texto para comparar encabezados ──────────────────

/**
 * Deja un encabezado comparable: sin tildes, sin puntuación y sin espacios.
 * "Número del caso radicado" -> "numerodelcasoradicado"
 * "N° Caso Radicado"         -> "ncasoradicado"
 */
function normalizarEncabezado(txt) {
    return String(txt === null || txt === undefined ? '' : txt)
        .replace(/[\u0300-\u036f]/g, '')     // quita tildes
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')           // quita puntos, comas, °, espacios
        .trim();
}

/**
 * El radicado es un número. En el Excel puede venir como texto ("2732572"),
 * como número (2732572), o con formato ("2.732.572" / "N° 2732572").
 * Se deja SOLO el bloque de dígitos. Si hay más de un bloque se toma el
 * último largo (los prefijos "N°" o "No" no dejan dígitos).
 */
function normalizarRadicado(valor) {
    if (valor === null || valor === undefined) return null;
    var crudo = String(valor).trim();
    if (!crudo) return null;
    // 2732572.0 (número de Excel con decimales) -> 2732572
    if (/^\d+\.0+$/.test(crudo)) crudo = crudo.replace(/\.0+$/, '');
    var bloques = crudo.match(/\d+/g);
    if (!bloques || !bloques.length) return null;
    var mejor = null;
    for (var i = 0; i < bloques.length; i++) {
        if (bloques[i].length >= 5) { mejor = bloques[i]; break; }
    }
    if (mejor === null) mejor = bloques[bloques.length - 1];
    return mejor.length >= 4 ? mejor : null;
}

/**
 * Normaliza una fecha a "AAAA-MM-DD" (el formato que usa el <input type="date">).
 * Acepta: Date, serial de Excel (número) y texto en formato dd/mm/aaaa o
 * aaaa-mm-dd. Si no se puede, devuelve null (no se inventa una fecha).
 */
function normalizarFecha(valor) {
    if (valor === null || valor === undefined || valor === '') return null;

    if (valor instanceof Date && !isNaN(valor.getTime())) {
        return isoDe(valor.getFullYear(), valor.getMonth() + 1, valor.getDate());
    }

    if (typeof valor === 'number' && isFinite(valor)) {
        // Serial de Excel (sistema 1900): 25569 -> 1970-01-01
        if (valor < 1 || valor > 2958465) return null;
        var dias = Math.floor(valor);
        var ms = Math.round((dias - 25569) * 86400 * 1000);
        var d = new Date(ms);
        if (isNaN(d.getTime())) return null;
        return isoDe(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
    }

    var s = String(valor).trim();
    if (!s) return null;

    var mIso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
    if (mIso) return isoDe(+mIso[1], +mIso[2], +mIso[3]);

    var mDm = /^(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})/.exec(s);
    if (mDm) {
        var dia = +mDm[1], mes = +mDm[2], anio = +mDm[3];
        if (anio < 100) anio += 2000;
        if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;
        return isoDe(anio, mes, dia);
    }

    return null;
}

function isoDe(anio, mes, dia) {
    if (!anio || !mes || !dia) return null;
    if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;
    var a = String(anio);
    var m = mes < 10 ? '0' + mes : String(mes);
    var d = dia < 10 ? '0' + dia : String(dia);
    return a + '-' + m + '-' + d;
}

// ─── Mapeo columna -> campo ───────────────────────────────────────────
// El ORDEN importa: gana la primera regla que calza con el encabezado y con
// la que todavía no tenga columna. Un encabezado no se asigna dos veces.

const REGLAS = [
    {
        campo: 'radicado',
        etiqueta: 'Número del caso radicado',
        exactos: ['numerodelcasoradicado', 'numerodecasoradicado', 'numeroradicado',
            'radicado', 'nrocasoradicado', 'numerocasoradicado', 'casoradicado',
            'numradicado', 'numerodelcaso', 'numerocaso', 'idcaso',
            'codigocasoradicado', 'consecutivocasoradicado', 'ncasoradicado'],
        regex: /radicad/
    },
    {
        campo: 'fechaAccidente',
        etiqueta: 'Fecha del accidente',
        exactos: ['fechaaccidente', 'fechadelaccidente', 'fechaocurrencia',
            'fechadeoccurencia', 'fechaevento', 'fechadelevento', 'fechaaccidentetrabajo'],
        regex: /fecha.*accidente|accidente.*fecha/
    },
    {
        campo: 'fechaRadicacion',
        etiqueta: 'Fecha de radicación del AT',
        exactos: ['fecharadicacion', 'fechaderadicacion', 'fechaderadicacionat',
            'fechaderadicaciondelat', 'fechaderadicacionaccidente', 'fechadepresentacion',
            'fechadeatencion'],
        regex: /radicac|presenta/
    },
    {
        campo: 'trabajador',
        etiqueta: 'Trabajador',
        exactos: ['trabajador', 'nombretrabajador', 'nombre', 'nombres', 'empleado',
            'nombreempleado', 'nombrecompleto', 'trabajadorafectado'],
        regex: /trabajador|empleado/
    },
    {
        campo: 'sede',
        etiqueta: 'Sede',
        exactos: ['sede', 'empresa', 'nombreempresa', 'centrodetrabajo', 'establecimiento',
            'sucursal', 'sedeempresa'],
        regex: /sede|empresa/
    },
    {
        campo: 'cargo',
        etiqueta: 'Cargo',
        exactos: ['cargo', 'ocupacion', 'puesto', 'cargoempleado'],
        regex: /cargo|ocupaci/
    }
];

/**
 * Arma el mapa campo -> índice de columna (0-based) a partir de los
 * encabezados de una fila. Una columna no se asigna dos veces.
 */
function mapearColumnas(encabezados) {
    var mapa = {};
    var usadas = {};
    for (var r = 0; r < REGLAS.length; r++) {
        var regla = REGLAS[r];
        var encontrado = -1;
        // 1) coincidencia EXACTA sobre el encabezado normalizado
        for (var i = 0; i < encabezados.length; i++) {
            if (usadas[i]) continue;
            var h = normalizarEncabezado(encabezados[i]);
            if (!h) continue;
            if (regla.exactos.indexOf(h) === -1) continue;
            encontrado = i;
            break;
        }
        // 2) respaldo por patrón
        if (encontrado === -1 && regla.regex) {
            for (var j = 0; j < encabezados.length; j++) {
                if (usadas[j]) continue;
                var h2 = normalizarEncabezado(encabezados[j]);
                if (!h2) continue;
                if (!regla.regex.test(h2)) continue;
                encontrado = j;
                break;
            }
        }
        if (encontrado === -1) continue;
        mapa[regla.campo] = encontrado;
        usadas[encontrado] = true;
    }
    return mapa;
}

/** La lista de columnas con su campo reconocido (para mostrar en la UI). */
function describirColumnas(encabezados, mapa) {
    var columnas = [];
    for (var i = 0; i < encabezados.length; i++) {
        var clave = null;
        for (var campo in mapa) {
            if (mapa[campo] === i) { clave = campo; break; }
        }
        columnas.push({ indice: i, titulo: String(encabezados[i] || ''), clave: clave });
    }
    return columnas;
}

/**
 * Detecta la fila de encabezado de una hoja: la primera que tenga una
 * columna que se reconozca como radicado. Devuelve
 * { filaHeader (1-based), mapa } o null.
 */
function detectarEncabezado(ws) {
    if (!ws || !ws['!ref']) return null;
    var rango = XLSX.utils.decode_range(ws['!ref']);
    var finFila = Math.min(rango.e.r, 30);   // el encabezado está arriba
    for (var r = rango.s.r; r <= finFila; r++) {
        var encabezados = [];
        for (var c = rango.s.c; c <= rango.e.c; c++) {
            var celda = ws[XLSX.utils.encode_cell({ r: r, c: c })];
            encabezados.push(celda ? celda.v : '');
        }
        var mapa = mapearColumnas(encabezados);
        if (mapa.radicado === undefined) continue;
        return { filaHeader: r + 1, mapa: mapa, encabezados: encabezados };
    }
    return null;
}

/**
 * Elige la hoja de datos: la primera que tenga una columna de radicado.
 * Si ninguna la tiene, devuelve null (con el motivo en el aviso).
 */
function elegirHoja(wb) {
    var nombres = wb.SheetNames || [];
    for (var i = 0; i < nombres.length; i++) {
        var ws = wb.Sheets[nombres[i]];
        var det = detectarEncabezado(ws);
        if (det) return { sheetName: nombres[i], ws: ws, det: det };
    }
    return null;
}

/**
 * Lee el Excel de Colmena y devuelve las filas normalizadas.
 *
 * @param {string} filePath - ruta absoluta del .xlsx / .xls
 * @returns {Object} { success, sheetName, filaHeader, columnas, filas, avisos, error }
 */
function leerColmenaExcel(filePath) {
    var avisos = [];
    try {
        if (!filePath) {
            return { success: false, error: { code: 'MISSING_PATH', message: 'Falta la ruta del archivo de Colmena' } };
        }
        if (!fs.existsSync(filePath)) {
            return { success: false, error: { code: 'NOT_FOUND', message: 'El archivo no existe: ' + filePath } };
        }
        var ext = String(filePath).toLowerCase().split('.').pop();
        if (ext !== 'xlsx' && ext !== 'xls' && ext !== 'xlsm' && ext !== 'csv') {
            return {
                success: false,
                error: { code: 'NOT_EXCEL', message: 'El archivo de Colmena tiene que ser un Excel (.xlsx / .xls)' }
            };
        }

        var wb = XLSX.readFile(filePath, { cellDates: true });
        if (!wb || !wb.SheetNames || !wb.SheetNames.length) {
            return { success: false, error: { code: 'EMPTY_BOOK', message: 'El Excel de Colmena está vacío' } };
        }

        var eleccion = elegirHoja(wb);
        if (!eleccion) {
            return {
                success: false,
                error: {
                    code: 'NO_RADICADO_COLUMN',
                    message: 'En el Excel de Colmena no encontré ninguna columna de radicado. Hojas revisadas: ' + wb.SheetNames.join(', ')
                },
                hojas: wb.SheetNames
            };
        }

        var det = eleccion.det;
        var mapa = det.mapa;
        var columnas = describirColumnas(det.encabezados, mapa);

        // Las columnas que no se reconocieron: aviso (no se adivinan).
        var sinClave = columnas.filter(function (c) { return !c.clave; });
        if (sinClave.length) {
            avisos.push('Columnas no reconocidas (se guardan igual, pero no se cruzan): ' +
                sinClave.map(function (c) { return c.titulo; }).join(', '));
        }
        if (mapa.fechaAccidente === undefined) {
            avisos.push('No encontré la columna de fecha del accidente: el cruce solo puede hacerse por radicado');
        }

        // Filas: desde la línea siguiente al encabezado hasta el final.
        var rango = XLSX.utils.decode_range(eleccion.ws['!ref']);
        var filas = [];
        var filasSinRadicado = 0;
        for (var r = det.filaHeader; r <= rango.e.r; r++) {
            var vacia = true;
            var valores = {};
            for (var campo in mapa) {
                var celda = eleccion.ws[XLSX.utils.encode_cell({ r: r, c: mapa[campo] })];
                var v = celda ? celda.v : null;
                valores[campo] = v;
                if (v !== null && v !== undefined && String(v).trim() !== '') vacia = false;
            }
            if (vacia) continue;

            var radicado = normalizarRadicado(valores.radicado);
            if (!radicado) { filasSinRadicado++; continue; }

            var fila = {
                radicado: radicado,
                fechaAccidente: normalizarFecha(valores.fechaAccidente),
                fechaRadicacion: normalizarFecha(valores.fechaRadicacion),
                trabajador: valores.trabajador ? String(valores.trabajador).trim() : null,
                sede: valores.sede ? String(valores.sede).trim() : null,
                cargo: valores.cargo ? String(valores.cargo).trim() : null,
                filaExcel: r + 1
            };
            // Todo lo que venga de más (columnas no reconocidas) queda a la mano.
            var extra = {};
            for (var i = 0; i < columnas.length; i++) {
                if (columnas[i].clave) continue;
                var cel = eleccion.ws[XLSX.utils.encode_cell({ r: r, c: columnas[i].indice })];
                if (cel && cel.v !== null && cel.v !== undefined && String(cel.v).trim() !== '') {
                    extra[columnas[i].titulo] = cel.v;
                }
            }
            fila.extra = extra;
            filas.push(fila);
        }

        if (filasSinRadicado) {
            avisos.push(filasSinRadicado + ' fila(s) del Excel quedaron afuera por no tener radicado');
        }

        console.log('[COLMENA][EXCEL] ' + filePath + ' -> hoja "' + eleccion.sheetName + '", ' +
            filas.length + ' fila(s) con radicado, encabezado en la fila ' + det.filaHeader);

        return {
            success: true,
            sheetName: eleccion.sheetName,
            filaHeader: det.filaHeader,
            columnas: columnas,
            filas: filas,
            filasSinRadicado: filasSinRadicado,
            avisos: avisos
        };
    } catch (e) {
        console.error('[COLMENA][EXCEL] Error:', e);
        return { success: false, error: { code: 'READ_FAILED', message: e.message } };
    }
}

module.exports = {
    leerColmenaExcel: leerColmenaExcel,
    normalizarEncabezado: normalizarEncabezado,
    normalizarRadicado: normalizarRadicado,
    normalizarFecha: normalizarFecha,
    mapearColumnas: mapearColumnas,
    detectarEncabezado: detectarEncabezado,
    elegirHoja: elegirHoja,
    REGLAS: REGLAS
};
