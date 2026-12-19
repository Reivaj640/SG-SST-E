'use strict';
// =====================================================================
// utils/registroEstadisticoExcel.js
// 📦1230 — Lector del Excel que alimenta el 3.2.3 "Registro y Análisis
// Estadístico" (Gestión de la Salud).
//
// QUÉ ES ESTE ARCHIVO
// El 3.2.3 muestra la tabla de accidentes (AT/EL) que el owner lee. El
// archivo puede ser el que la empresa lleva a mano o el que exporta la
// ARL Colmena desde la Oficina Virtual:
//   Reportes -> Accidentalidad - Enfermedad Laboral ->
//   "Eventos Accidente y Enfermedad Laboral por Empresa" -> Exportar Reporte
//
// REGLA DE ORO (nada se inventa)
// · Las columnas se buscan POR NOMBRE (encabezado normalizado + alias), nunca
//   por posición: el export de Colmena trae ~44 columnas y puede cambiar de
//   orden o traer columnas de más.
// · El AÑO y el MES se DERIVAN de la fecha del evento (Colmena no trae "Año").
// · Si una columna no se reconoce, la fila se guarda con lo que sí se entendió
//   y se reporta como aviso: no se adivina el resto.
// · La forma del registro es SIEMPRE la misma: 19 valores (índice 0..18).
//   El render del módulo usa índices literales, así que el orden es un
//   contrato (ver COLUMNAS al final de este archivo).
//
// Módulo PURO: no depende de Electron ni de la base (igual que
// utils/colmenaExcel.js). Se puede correr con node pelado y probar en
// aislamiento.
// =====================================================================

const XLSX = require('xlsx');
const fs = require('fs');
const path = require('path');

// El normalizador de encabezados ya existe y está probado: se reusa en vez de
// inventar un segundo normalizador que se comporte distinto.
const { normalizarFecha } = require('./colmenaExcel');

/**
 * Normaliza un encabezado para poder compararlo: sin tildes, sin puntuacion
 * y sin espacios.
 *
 * OJO: el helper de colmenaExcel QUITA la letra acentuada en vez de
 * convertirla ("Descripci\u00f3n" -> "descripcin"), y en los encabezados de
 * Excel las tildes vienen compuestas (U+00F3). Este normalizador convierte
 * de verdad: "Descripci\u00f3n" -> "descripcion".
 */
function normalizarEncabezado(txt) {
  return String(txt === null || txt === undefined ? '' : txt)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

// La forma del registro (19 valores). El orden es un CONTRATO con el render
// del 3.2.3 (COLUMNS en registro-estadistico.js).
const COLUMNAS = [
  { indice: 0, campo: 'anio',          etiqueta: 'Año' },
  { indice: 1, campo: 'fecha',         etiqueta: 'Fecha' },
  { indice: 2, campo: 'mes',           etiqueta: 'Mes' },
  { indice: 3, campo: 'ciudad',        etiqueta: 'Ciudad' },
  { indice: 4, campo: 'evento',        etiqueta: 'Evento' },
  { indice: 5, campo: 'nombre',        etiqueta: 'Nombre Completo' },
  { indice: 6, campo: 'identificacion', etiqueta: 'Identificación' },
  { indice: 7, campo: 'cargo',         etiqueta: 'Cargo' },
  { indice: 8, campo: 'tipoEvento',    etiqueta: 'Tipo Evento' },
  { indice: 9, campo: 'severidad',     etiqueta: 'Severidad' },
  { indice: 10, campo: 'estado',       etiqueta: 'Estado' },
  { indice: 11, campo: 'mortal',       etiqueta: 'Mortal' },
  { indice: 12, campo: 'parteAfectada', etiqueta: 'Parte Afectada' },
  { indice: 13, campo: 'mecanismo',    etiqueta: 'Mecanismo' },
  { indice: 14, campo: 'lugar',        etiqueta: 'Lugar' },
  { indice: 15, campo: 'agente',       etiqueta: 'Agente' },
  { indice: 16, campo: 'tipoLesion',   etiqueta: 'Tipo Lesión' },
  { indice: 17, campo: 'descripcion',  etiqueta: 'Descripción' },
  { indice: 18, campo: 'diasIT',       etiqueta: 'Días IT' },
];

// El mes va en minúsculas y con el nombre completo: es lo que usa el tablero
// (MONTHS en registro-estadistico.js).
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

// ─── Mapeo columna -> campo ───────────────────────────────────────────
// El ORDEN importa: gana la primera regla que calza con el encabezado y con
// la que todavía no tenga columna. Un encabezado no se asigna dos veces.
//
// `exactos` gana siempre; `regex` es el respaldo. `excluir` descarta columnas
// que se parecen pero NO son la que se busca (por ejemplo "Días IT
// Aprobados" no es "Días IT").
const REGLAS = [
  {
    campo: 'fechaOcurrencia',
    etiqueta: 'Fecha de ocurrencia AT',
    exactos: ['fechadeocurrenciaat', 'fechaocurrenciaat', 'fechadeocurrencia', 'fechaocurrencia'],
    regex: /fecha.*ocurrencia/
  },
  {
    campo: 'fechaDiagnostico',
    etiqueta: 'Fecha diagnóstico EL',
    exactos: ['fechadediagnosticoel', 'fechadiagnosticoel', 'fechadediagnostico', 'fechadiagnostico'],
    regex: /fecha.*diagnostico/
  },
  {
    campo: 'fecha',
    etiqueta: 'Fecha del incidente',
    exactos: ['fechadelincidente', 'fechadelaccidente', 'fechaaccidente', 'fechaevento',
      'fechadeoccurencia', 'fechadeevento'],
    regex: /fecha.*(incidente|accidente|evento)/
  },
  {
    campo: 'anio',
    etiqueta: 'Año',
    exactos: ['anio', 'anodelevento', 'anodelaccidente', 'anodelregistro'],
    regex: /^anio/
  },
  {
    campo: 'mes',
    etiqueta: 'Mes',
    exactos: ['mes', 'mesdelevento', 'mesdeoccurencia'],
    regex: /^mes/
  },
  {
    campo: 'ciudad',
    etiqueta: 'Ciudad',
    exactos: ['ciudad', 'ciudaddeocurrencia', 'ciudaddelevento', 'ciudaddondeocurrio'],
    regex: /^ciudad/
  },
  {
    // OJO: 'Tipo Evento'/'Tipo accidente' es la CLASIFICACIÓN (laboral,
    // deportivo). Va ANTES que 'evento' para que no se lo robe.
    campo: 'tipoEvento',
    etiqueta: 'Tipo Evento',
    exactos: ['tipoevento', 'tipoaccidente', 'tipodelaccidente', 'clasificaciondelevento',
      'clasedeevento', 'origenaccidente'],
    regex: /tipo.*(evento|accidente)|clasificacion.*evento/
  },
  {
    campo: 'mecanismo',
    etiqueta: 'Mecanismo',
    exactos: ['mecanismo', 'mecanismodelevento', 'mecanismocausa', 'mecanismodelaccidente'],
    regex: /mecanismo/
  },
  {
    campo: 'lugar',
    etiqueta: 'Lugar',
    exactos: ['lugar', 'lugardelevento', 'lugardelaccidente', 'sitio', 'sitiodelevento'],
    regex: /^lugar/
  },
  {
    campo: 'agente',
    etiqueta: 'Agente',
    exactos: ['agente', 'agentecausante', 'agentequeorigino', 'agentedelevento'],
    regex: /^agente/
  },
  {
    campo: 'tipoLesion',
    etiqueta: 'Tipo Lesión',
    exactos: ['tipolesion', 'tipodelesion', 'lesion', 'tipodelesionat'],
    regex: /lesion/
  },
  {
    campo: 'descripcion',
    etiqueta: 'Descripción',
    exactos: ['descripcion', 'descripciondelevento', 'descripcionevento', 'relatodescripcion',
      'descripciondelaccidente'],
    regex: /descripcion/
  },
  {
    campo: 'evento',
    etiqueta: 'Evento',
    exactos: ['evento', 'eventoat', 'eventoate', 'tipoeventoat', 'naturalezadelevento',
      'eventoael'],
    regex: /evento/
  },
  {
    campo: 'nombres',
    etiqueta: 'Nombres',
    exactos: ['nombres', 'nombre', 'nombrecompleto', 'nombrecompletodeltrabajador',
      'nombreempleado', 'trabajador'],
    regex: /^nombre/
  },
  {
    campo: 'apellidos',
    etiqueta: 'Apellidos',
    exactos: ['apellidos', 'apellido'],
    regex: /^apellido/
  },
  {
    campo: 'identificacion',
    etiqueta: 'Identificación',
    exactos: ['identificacion', 'numeroidentificacion', 'nroidentificacion', 'identificaciondeltrabajador',
      'cedula', 'numerocedula', 'documento', 'numerodocumento', 'nrodocumento'],
    regex: /identific|cedula|documento/
  },
  {
    campo: 'cargo',
    etiqueta: 'Cargo',
    exactos: ['cargo', 'cargoempleado', 'ocupacion', 'puesto', 'cargoactual'],
    regex: /cargo|ocupaci/
  },
  {
    campo: 'severidad',
    etiqueta: 'Severidad',
    exactos: ['severidad', 'gravedad', 'severidaddelevento', 'severidadaccidente'],
    regex: /severidad|gravedad/
  },
  {
    campo: 'estado',
    etiqueta: 'Estado',
    exactos: ['estado', 'estadodelcaso', 'estadodelevento', 'estadoactual', 'situacion'],
    regex: /^estado/
  },
  {
    campo: 'mortal',
    etiqueta: 'Marca mortal',
    exactos: ['marcamortal', 'eventosmortales', 'fallecido', 'mortalidad', 'esfallecido',
      'marcafallecimiento'],
    regex: /mortal|fallecid/
  },
  {
    campo: 'parteAfectada',
    etiqueta: 'Parte Afectada AT',
    exactos: ['parteafectadaat', 'parteafectada', 'partedelcuerpoafectada', 'parteafectadaenat',
      'partedelcuerpo', 'parteafectadaenel'],
    regex: /parte.*afectada/
  },
  {
    campo: 'diasIT',
    etiqueta: 'Días IT',
    exactos: ['diasit', 'diasittotales', 'totaldiasit', 'diasdeit', 'diasincapacidad',
      'numerodediasit', 'diasdeincapacidad'],
    regex: /dias.*it|it.*dias|dias.*incapacidad/,
    // "Días IT Aprobados" y "Días IT Liquidados" NO son los días totales.
    excluir: ['aprobado', 'liquidado']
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
    var i, h;

    // 0) los encabezados que la regla descarta (no son el campo buscado)
    var descartada = function (nombre) {
      if (!regla.excluir) return false;
      for (var k = 0; k < regla.excluir.length; k++) {
        if (nombre.indexOf(regla.excluir[k]) !== -1) return true;
      }
      return false;
    };

    // 1) coincidencia EXACTA sobre el encabezado normalizado
    for (i = 0; i < encabezados.length; i++) {
      if (usadas[i]) continue;
      h = normalizarEncabezado(encabezados[i]);
      if (!h) continue;
      if (descartada(h)) continue;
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
        if (descartada(h2)) continue;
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
 * Detecta la fila de encabezados: la de las primeras filas que más columnas
 * reconozca. Así el export de Colmena (que puede venir con un título arriba)
 * también se lee.
 */
function detectarEncabezado(ws) {
  if (!ws || !ws['!ref']) return null;
  var rango = XLSX.utils.decode_range(ws['!ref']);
  var finFila = Math.min(rango.e.r, 29);   // el encabezado está arriba
  var mejor = null;
  for (var r = rango.s.r; r <= finFila; r++) {
    var encabezados = [];
    for (var c = rango.s.c; c <= rango.e.c; c++) {
      var celda = ws[XLSX.utils.encode_cell({ r: r, c: c })];
      encabezados.push(celda ? celda.v : '');
    }
    var mapa = mapearColumnas(encabezados);
    var cuantos = Object.keys(mapa).length;
    if (cuantos < 3) continue;
    if (!mejor || cuantos > mejor.cuantos) {
      mejor = { filaHeader: r + 1, mapa: mapa, encabezados: encabezados, cuantos: cuantos };
    }
  }
  return mejor;
}

/** Elige la hoja de datos: la que más columnas reconozca. */
function elegirHoja(wb) {
  var nombres = wb.SheetNames || [];
  var mejor = null;
  for (var i = 0; i < nombres.length; i++) {
    var ws = wb.Sheets[nombres[i]];
    var det = detectarEncabezado(ws);
    if (!det) continue;
    if (!mejor || det.cuantos > mejor.det.cuantos) {
      mejor = { sheetName: nombres[i], ws: ws, det: det };
    }
  }
  return mejor;
}

/** 'AT' -> 'At', 'EL'/'EP' -> 'Ep'. Es lo que usan los badges del 3.2.3. */
function normalizarEvento(valor) {
  var s = String(valor === null || valor === undefined ? '' : valor).trim().toUpperCase();
  if (!s) return '';
  if (s.indexOf('EL') === 0 || s === 'EP' || s.indexOf('ENFERMEDAD') !== -1) return 'Ep';
  if (s.indexOf('AT') === 0 || s.indexOf('ACCIDENTE') !== -1) return 'At';
  return String(valor).trim();
}

/** La marca mortal se guarda como SI/NO (así lo pintan los badges). */
function normalizarMortal(valor) {
  var s = String(valor === null || valor === undefined ? '' : valor).trim().toUpperCase();
  if (!s) return '';
  if (s === 'SI' || s === 'S' || s === 'X' || s === 'VERDADERO' || s === 'TRUE' || s === '1') return 'SI';
  if (s === 'NO' || s === 'N' || s === 'FALSO' || s === 'FALSE' || s === '0') return 'NO';
  return String(valor).trim();
}

/** Texto de una celda, sin basura. */
function texto(valor) {
  if (valor === null || valor === undefined) return '';
  return String(valor).trim();
}

/**
 * Lee el Excel del 3.2.3 y devuelve los registros con la forma de 19 valores.
 *
 * @param {string} filePath - ruta absoluta del .xlsx / .xls
 * @returns {Object} { success, registros, avisos, encabezados, columnas, omitidos, error }
 */
/**
 * 1240 — ¿Este buffer es un Excel de verdad? (OLE2 del .xls o ZIP del .xlsx)
 */
function _pareceExcelBin(buf) {
  if (!buf || buf.length < 4) return false;
  if (buf[0] === 0xD0 && buf[1] === 0xCF && buf[2] === 0x11 && buf[3] === 0xE0) return true;
  if (buf[0] === 0x50 && buf[1] === 0x4B) return true;
  return false;
}

/**
 * 1240 — Lee el archivo como Excel, aunque venga envuelto en el JSON que
 * devuelve la API de la ARL ({"bytes": "<base64 del .xls>"}). Si se guarda
 * ese JSON tal cual, el lector no entiende nada: se desempaqueta primero.
 */
function _leerLibroExcel(filePath) {
  var buf = null;
  try {
    buf = fs.readFileSync(filePath);
  } catch (e) {
    return { motivo: 'No se pudo abrir el archivo: ' + e.message };
  }
  var cabeza = buf.slice(0, 64).toString('utf8').trim();
  if (cabeza.charAt(0) === '{' || cabeza.charAt(0) === '[') {
    var obj = null;
    try {
      obj = JSON.parse(buf.toString('utf8'));
    } catch (e) {
      obj = null;
    }
    if (obj && typeof obj === 'object') {
      // Es un JSON: el Excel tiene que venir adentro (la API de la ARL
      // responde {"bytes": "<base64>"}). Si no viene, se dice POR QUE.
      var claves = ['bytes', 'data', 'content', 'file'];
      var base64 = null;
      var clave = null;
      for (var i = 0; i < claves.length; i++) {
        if (typeof obj[claves[i]] === 'string' && obj[claves[i]].length) {
          base64 = obj[claves[i]];
          clave = claves[i];
          break;
        }
      }
      if (!base64) {
        return { motivo: 'El archivo es un JSON, pero no trae el Excel adentro' };
      }
      var limpio = base64.indexOf('base64,') >= 0 ? base64.slice(base64.indexOf('base64,') + 7) : base64;
      var bin = Buffer.from(limpio, 'base64');
      if (!bin.length) {
        return { motivo: 'El archivo es un JSON con el Excel vacio adentro' };
      }
      if (!_pareceExcelBin(bin)) {
        return { motivo: 'El archivo es un JSON, pero lo que trae adentro no es un Excel' };
      }
      try {
        return { wb: XLSX.read(bin, { type: 'buffer' }), json: true, clave: clave };
      } catch (e) {
        return { motivo: 'El archivo es un JSON con el Excel adentro, pero no se pudo leer: ' + e.message };
      }
    }
  }
  try {
    return { wb: XLSX.readFile(filePath) };
  } catch (e) {
    return { motivo: 'No se pudo leer el Excel: ' + e.message };
  }
}

function leerRegistroEstadistico(filePath) {
  var avisos = [];
  try {
    if (!filePath) {
      return { success: false, error: { code: 'MISSING_PATH', message: 'Falta la ruta del archivo' } };
    }
    if (!fs.existsSync(filePath)) {
      return { success: false, error: { code: 'NOT_FOUND', message: 'El archivo no existe: ' + filePath } };
    }
    var ext = String(filePath).toLowerCase().split('.').pop();
    if (ext !== 'xlsx' && ext !== 'xls' && ext !== 'xlsm' && ext !== 'csv') {
      return {
        success: false,
        error: { code: 'NOT_EXCEL', message: 'El archivo tiene que ser un Excel (.xlsx / .xls)' }
      };
    }

    // SIN cellDates: la celda de fecha llega como serial de Excel (numero) y se
// convierte con UTC. Con cellDates el Date cae en la zona horaria local y
// la fecha se corre un dia (el 15 aparece como 14).
// 1240: la API de la ARL devuelve el Excel DENTRO de un JSON
    // ({"bytes": "<base64>"}): si el archivo en disco es ese JSON, se
    // desempaqueta y se lee el Excel de verdad.
    var libro = _leerLibroExcel(filePath);
    if (!libro || !libro.wb) {
      return {
        success: false,
        error: { code: 'NO_SE_PUDO_LEER', message: (libro && libro.motivo) || 'No se pudo leer el archivo' }
      };
    }
    var wb = libro.wb;
    if (!wb || !wb.SheetNames || !wb.SheetNames.length) {
      return { success: false, error: { code: 'EMPTY_BOOK', message: 'El Excel está vacío' } };
    }

    var eleccion = elegirHoja(wb);
    if (!eleccion) {
      return {
        success: false,
        error: {
          code: 'NO_RECONOCIDO',
          message: 'No encontré una fila de encabezados que entienda. Hojas revisadas: ' + wb.SheetNames.join(', ')
        },
        hojas: wb.SheetNames
      };
    }

    var det = eleccion.det;
    var mapa = det.mapa;
    var encabezados = det.encabezados;
    var columnas = describirColumnas(encabezados, mapa);

    // Las columnas que no se reconocieron: aviso (no se adivinan).
    var sinClave = columnas.filter(function (c) { return !c.clave; });
    if (sinClave.length) {
      avisos.push('Columnas que no se usan en la tabla: ' +
        sinClave.map(function (c) { return c.titulo; }).join(', '));
    }

    var rango = XLSX.utils.decode_range(eleccion.ws['!ref']);
    var registros = [];
    var omitidos = 0;

    function celda(fila, col) {
      if (col === undefined || col === null || col < 0) return null;
      var c = eleccion.ws[XLSX.utils.encode_cell({ r: fila, c: col })];
      return c ? c.v : null;
    }

    for (var r = det.filaHeader; r <= rango.e.r; r++) {
      var crudo = {};
      var hayAlgo = false;
      for (var campo in mapa) {
        var v = celda(r, mapa[campo]);
        crudo[campo] = v;
        if (v !== null && v !== undefined && texto(v) !== '') hayAlgo = true;
      }
      if (!hayAlgo) continue;

      // La fecha: la del evento (AT o EL). Si no hay, la del incidente.
      var fecha = normalizarFecha(crudo.fechaOcurrencia) ||
        normalizarFecha(crudo.fechaDiagnostico) ||
        normalizarFecha(crudo.fecha) || '';

      // El AÑO: el que venga en el archivo; si no, el de la fecha.
      var anio = parseInt(texto(crudo.anio), 10);
      if (!anio || isNaN(anio)) {
        anio = fecha ? parseInt(fecha.slice(0, 4), 10) : NaN;
      }
      if (!anio || anio < 2000 || anio > 2099) { omitidos++; continue; }

      // El MES: el que venga en el archivo; si no, el de la fecha.
      var mes = texto(crudo.mes);
      if (!mes && fecha) {
        var m = parseInt(fecha.slice(5, 7), 10);
        if (m >= 1 && m <= 12) mes = MESES[m - 1];
      }

      var nombre = texto(crudo.nombres);
      var apellido = texto(crudo.apellidos);
      var nombreCompleto = [nombre, apellido].filter(function (x) { return !!x; }).join(' ');

      registros.push([
        anio,                                        // 0: anio
        fecha,                                       // 1: fecha
        mes,                                         // 2: mes
        texto(crudo.ciudad),                         // 3: ciudad
        normalizarEvento(crudo.evento),              // 4: evento
        nombreCompleto,                              // 5: nombreCompleto
        texto(crudo.identificacion),                 // 6: identificacion
        texto(crudo.cargo),                          // 7: cargo
        texto(crudo.tipoEvento),                     // 8: tipoEvento
        texto(crudo.severidad),                      // 9: severidad
        texto(crudo.estado),                         // 10: estado
        normalizarMortal(crudo.mortal),              // 11: mortal
        texto(crudo.parteAfectada),                  // 12: parteAfectada
        texto(crudo.mecanismo),                      // 13: mecanismo
        texto(crudo.lugar),                          // 14: lugar
        texto(crudo.agente),                         // 15: agente
        texto(crudo.tipoLesion),                     // 16: tipoLesion
        texto(crudo.descripcion),                    // 17: descripcion
        texto(crudo.diasIT)                          // 18: diasIT
      ]);
    }

    if (omitidos) {
      avisos.push(omitidos + ' fila(s) quedaron afuera porque no tienen un año válido');
    }

    console.log('[REG-EST][EXCEL] ' + path.basename(filePath) + ' -> hoja "' + eleccion.sheetName +
      '", encabezado en la fila ' + det.filaHeader + ', ' + registros.length + ' registro(s)' +
      (omitidos ? ', ' + omitidos + ' omitido(s)' : ''));

    return {
      success: true,
      sheetName: eleccion.sheetName,
      filaHeader: det.filaHeader,
      encabezados: encabezados,
      columnas: columnas,
      registros: registros,
      omitidos: omitidos,
      avisos: avisos
    };
  } catch (e) {
    console.error('[REG-EST][EXCEL] Error:', e);
    return { success: false, error: { code: 'READ_FAILED', message: e.message } };
  }
}

module.exports = {
  leerRegistroEstadistico: leerRegistroEstadistico,
  normalizarEncabezado: normalizarEncabezado,
  mapearColumnas: mapearColumnas,
  describirColumnas: describirColumnas,
  detectarEncabezado: detectarEncabezado,
  elegirHoja: elegirHoja,
  normalizarEvento: normalizarEvento,
  normalizarMortal: normalizarMortal,
  COLUMNAS: COLUMNAS,
  MESES: MESES,
  REGLAS: REGLAS
};
