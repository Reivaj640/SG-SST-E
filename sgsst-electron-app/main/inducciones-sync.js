'use strict';
/**
 * main/inducciones-sync.js
 *
 * 📦1259 — La SINCRONIZACION de las inducciones (1.1 Induccion y Reinduccion):
 * el refresh de Power Query del Excel de Google Forms y la lectura del archivo.
 *
 * QUE HACE (lo que hoy vive dentro de main.js, sin cambios de comportamiento)
 * · Busca la carpeta de inducciones de la empresa: "1. Recursos / 1.1
 *   Induccion y Reinduccion", con tres plan B por nombre (contiene "inducion",
 *   1.1/1.2 con "inducion", o cualquier 1.1).
 * · Busca el Excel: .xlsx/.xls (no ~$) cuyo nombre sea de induccion, de FO-046
 *   o de Registro.
 * · Refresca el Power Query por COM (un .vbs temporal + cscript.exe): abre
 *   Excel invisible, hace RefreshAll, espera la descarga de Forms, guarda y
 *   cierra.
 * · Relee el Excel con xlsx y parsea las filas.
 *
 * QUE CAMBIA (y por que)
 * · 📦1259 · El refresh recibe si el Excel se muestra a la vista (el interruptor
 *   "Mostrar Excel durante la sincronizacion"). Antes estaba fijo en False.
 * · 📦1259 · Un TIMEOUT del refresh ya no se reporta como exito. Antes el VBS
 *   avisaba "WARNING: Timeout", followed de Save/Close/Quit y "SUCCESS", asi
 *   que un Power Query que no bajaba se reportaba como "Sincronizacion
 *   Completa".
 *   Ahora sale con codigo de error y NO guarda el archivo (quedaria con los
 *   datos viejos).
 * · 📦1259 · La sincronizacion no se superpone: hay un candado propio (el del
 *   reloj solo cubre sus corridas).
 *
 * DONDE VIVE EL RESULTADO
 * El Excel es la fuente de verdad (el modulo 1.1 es de solo lectura sobre el
 * archivo). El reloj guarda el resultado de la corrida por empresa en
 * `inducciones-ultima-sync.json` (ver main/inducciones-ultima-sync.js).
 */

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const MOD = 'INDUCCIONES-SYNC';

// Las fases del avance, en el orden que ve el owner en el boton.
const FASES = ['Archivo', 'Power Query', 'Lectura', 'Datos'];

/**
 * 📦1259 · El techo del refresh de Power Query. MEDIDO en la app real
 * (23-dic-2026): con 60 s el refresh seguia bajando al minuto 70 y el
 * VBS cortaba la sincronizacion ("Timeout de actualizacion alcanzado"),
 * asi que el boton moria a mitad del trabajo. Los datos de Google Forms
 * bajan por internet: 5 MINUTOS dan margen sin dejar la app colgada (el
 * reloj por empresa del 3.2.3 da 9).
 */
const TIMEOUT_REFRESH_SEGUNDOS = 300;
const MINUTOS_REFRESH = Math.round(TIMEOUT_REFRESH_SEGUNDOS / 60);

// 📦588 (main.js) · xlsx es opcional: si no esta, el modulo avisa en vez de
// reventar la app.
let xlsx = null;
try {
  xlsx = require('xlsx');
} catch (e) {
  xlsx = null;
}

// El candado: dos refresh sobre el mismo libro se pisan.
let _corriendo = null;

/** La razon social de un nombre, sin tildes (para comparar carpetas). */
function _normalizar(texto) {
  return String(texto || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function _log(op, msg, nivel) {
  try {
    if (op && typeof op.log === 'function') op.log(msg, nivel || 'INFO');
  } catch (e) { /* el log nunca rompe la sincronizacion */ }
}

/**
 * 📦1259 · La raiz de la empresa (del config.json). Mismo criterio que
 * `getCompanyRootPath` de main.js: primero `root`, si no `ruta_base`.
 */
async function resolverRaizEmpresa(configPath, companyName) {
  if (!configPath) return null;
  const nombre = String(companyName || '').trim();
  if (!nombre) return null;
  try {
    const crudo = await fsp.readFile(configPath, 'utf8').catch(() => '{}');
    const config = JSON.parse(crudo);
    const paths = (config && config.companyPaths) || {};
    const clave = Object.keys(paths).find(function (k) {
      return String(k).toLowerCase().trim() === nombre.toLowerCase().trim();
    });
    if (!clave) return null;
    const c = paths[clave] || {};
    return c.root || c.ruta_base || null;
  } catch (e) {
    return null;
  }
}

/**
 * 📦1259 · La carpeta de inducciones y el Excel de la empresa.
 * Devuelve `{ carpeta, archivo, ruta }` o null con el motivo del fallo.
 */
async function buscarArchivoInducciones(rootPath, op) {
  const opciones = op || {};
  if (!rootPath) return { error: 'Empresa no encontrada' };
  const recursosPath = path.join(rootPath, '1. Recursos');
  let targetPath = path.join(recursosPath, '1.1 Inducción y Reinducción');

  if (!fs.existsSync(targetPath)) {
    _log(opciones, 'Ruta estándar no existe, buscando alternativas...', 'DEBUG');
    if (fs.existsSync(recursosPath)) {
      const subs = await fsp.readdir(recursosPath);
      // PRIORIDAD 1: carpeta que contenga "induccion" o "reinduccion".
      const indFolder = subs.find(function (s) {
        const norm = _normalizar(s);
        return norm.indexOf('induccion') !== -1 || norm.indexOf('reinduccion') !== -1;
      });
      // PRIORIDAD 2: 1.1 o 1.2 con "induccion".
      const indFolderNumeric = subs.find(function (s) {
        const norm = _normalizar(s);
        return (s.startsWith('1.1') || s.startsWith('1.2')) && norm.indexOf('induccion') !== -1;
      });
      // PRIORIDAD 3: cualquier 1.1.
      const fallbackFolder = subs.find(function (s) {
        return s.includes('1.1') || _normalizar(s).indexOf('inducci') !== -1;
      });
      const finalFolder = indFolder || indFolderNumeric || fallbackFolder;
      if (finalFolder) targetPath = path.join(recursosPath, finalFolder);
    }
  }

  if (!fs.existsSync(targetPath)) {
    return { error: 'Carpeta de inducciones no encontrada' };
  }

  const files = await fsp.readdir(targetPath);
  const excelFile = files.find(function (f) {
    if (f.startsWith('~$') || !(f.endsWith('.xlsx') || f.endsWith('.xls'))) return false;
    const lower = f.toLowerCase();
    return lower.indexOf('inducción') !== -1 ||
      lower.indexOf('induccion') !== -1 ||
      lower.indexOf('inducciones') !== -1 ||
      lower.indexOf('fo-046') !== -1 ||
      lower.indexOf('fo_046') !== -1 ||
      lower.indexOf('registro') !== -1;
  });

  if (!excelFile) {
    return { error: 'Archivo Excel de inducciones no encontrado' };
  }

  return {
    carpeta: targetPath,
    archivo: excelFile,
    ruta: path.join(targetPath, excelFile)
  };
}

/**
 * 📦1259-fix · Los pids de EXCEL.EXE que hay vivos AHORA.
 * Sirve para no tocar el Excel del usuario: el watchdog solo mata los que
 * APARECIERON con nuestra corrida (CreateObject crea una instancia aparte:
 * medido, dos CreateObject = dos EXCEL.EXE).
 */
function _pidsExcel() {
  try {
    const salida = require('child_process').execFileSync(
      'tasklist', ['/FI', 'IMAGENAME eq EXCEL.EXE', '/NH'],
      { encoding: 'latin1', windowsHide: true, timeout: 10000 }
    );
    const pids = [];
    String(salida || '').split(/\r?\n/).forEach(function (linea) {
      const m = linea.match(/EXCEL\.EXE\s+(\d+)/i);
      if (m) pids.push(Number(m[1]));
    });
    return pids;
  } catch (e) { return []; }
}

/** 📦1259-fix · Mata un proceso por pid (solo los Excel de nuestra corrida). */
function _matarProceso(pid) {
  try {
    require('child_process').execFileSync(
      'taskkill', ['/PID', String(pid), '/T', '/F'],
      { windowsHide: true, timeout: 10000 }
    );
  } catch (e) { /* ya estaba muerto */ }
}

/**
 * 📦1259-fix (23-dic-2026) · El refresh del Power Query por COM, MEDIDO.
 *
 * Lo que se midió en la app real (no es suposición):
 * · `Application.BackgroundQueryDownloading` NO EXISTE en este Excel: la
 *   lectura falla con 438 ("El objeto no acepta esta propiedad o metodo").
 *   El VBS viejo esperaba ESE flag y, con `On Error Resume Next`, el bucle
 *   entraba igual: gastaba los 300 s a ciegas y salia con "timeout" SIN
 *   GUARDAR. El boton de Sincronizar nunca funciono.
 * · La consulta NO necesita credenciales: es un Sheet PUBLICO
 *   (`Web.Contents(".../pub?output=xlsx")`), HTTP 200 en 2,9 s.
 * · Con la conexion Mashup en modo SINCRONICO (`BackgroundQuery = False`),
 *   `Connection.Refresh` termina en 7,6 s y trae el ERROR REAL de Excel
 *   (1004 - [DataSource.Error] Web.Contents failed to get contents from ...).
 *
 * Ahora: la conexion se pone sincronica, se refresca, y el error que sube al
 * owner es el de Excel (no un timeout inventado).
 *
 * · `visible`: si es true, el Excel se abre A LA VISTA (para ver un aviso).
 * · El techo de `TIMEOUT_REFRESH_SEGUNDOS` es ahora el WATCHDOG del proceso
 *   principal (si el Excel se queda colgado de verdad, se lo mata): el VBS ya
 *   no espera con un reloj propio.
 */
/**
 * 📦1259-fix · Que significa cada codigo del VBS del refresh.
 * El 5 es el que importa: trae el ERROR REAL de Excel (1004 - [DataSource.Error]
 * Web.Contents failed to get contents from ...), no un timeout inventado.
 */
const CODIGOS_REFRESH = {
  1: 'No se encontro el Excel de inducciones.',
  2: 'No se pudo abrir Excel.',
  3: 'El Excel quedo bloqueado (abierto en otro Excel o tomado por el Drive). Cerra Excel y reintenta.',
  4: 'Ese Excel no tiene consultas de Power Query: no hay nada que sincronizar.',
  5: 'Excel no pudo actualizar la consulta.',
  6: 'No se pudo guardar el Excel (puede estar bloqueado por el Drive).'
};

function refreshExcelPowerQuery(filePath, opciones) {
  const op = opciones || {};
  const visible = !!op.visible;
  return new Promise(function (resolve, reject) {
    _log(op, 'Iniciando actualizacion de Power Query', 'INFO');
    _log(op, 'Ruta del archivo: ' + filePath, 'DEBUG');

    const vbsPath = path.join(os.tmpdir(), 'refresh_excel_' + Date.now() + '.vbs');

    const vbsScript = [
      'On Error Resume Next',
      '',
      'Dim excelApp',
      'Dim workbook',
      'Dim fso',
      'Dim filePath',
      'Dim visible',
      'Dim conn',
      'Dim i',
      'Dim n',
      'Dim mashup',
      'Dim bg',
      'Dim t',
      'Dim det',
      '',
      'If WScript.Arguments.Count = 0 Then',
      '    WScript.Echo "ERROR|1|No se recibio la ruta del Excel"',
      '    WScript.Quit 1',
      'End If',
      'filePath = WScript.Arguments(0)',
      '',
      "' El segundo argumento dice si el Excel se ve a la vista (1) o no (0).",
      'visible = False',
      'If WScript.Arguments.Count > 1 Then',
      '    If LCase(WScript.Arguments(1)) = "1" Then visible = True',
      'End If',
      '',
      'Set fso = CreateObject("Scripting.FileSystemObject")',
      '',
      'If Not fso.FileExists(filePath) Then',
      '    WScript.Echo "ERROR|1|El archivo no existe: " & filePath',
      '    WScript.Quit 1',
      'End If',
      '',
      "' Excel PROPIO: CreateObject crea una instancia aparte (medido), asi",
      "' que el Excel que tenga abierto el usuario no se toca.",
      'Set excelApp = CreateObject("Excel.Application")',
      '',
      'If Err.Number <> 0 Then',
      '    WScript.Echo "ERROR|2|No se pudo iniciar Excel: " & Err.Description',
      '    WScript.Quit 1',
      'End If',
      'Err.Clear',
      '',
      'excelApp.Visible = visible',
      'excelApp.DisplayAlerts = False',
      'excelApp.AskToUpdateLinks = False',
      'excelApp.EnableEvents = False',
      '',
      'Set workbook = excelApp.Workbooks.Open(filePath)',
      '',
      'If Err.Number <> 0 Then',
      '    WScript.Echo "ERROR|2|No se pudo abrir el archivo: " & Err.Description',
      '    If Not workbook Is Nothing Then workbook.Close False',
      '    excelApp.Quit',
      '    WScript.Quit 2',
      'End If',
      'Err.Clear',
      '',
      "' Si quedo en solo lectura, el refresh no sirve de nada: se dice.",
      'If workbook.ReadOnly Then',
      '    WScript.Echo "ERROR|3|El archivo quedo en solo lectura (abierto en otro Excel o bloqueado por el Drive)"',
      '    workbook.Close False',
      '    excelApp.Quit',
      '    WScript.Quit 3',
      'End If',
      '',
      "' La conexion de Power Query (proveedor Mashup) del libro.",
      'mashup = 0',
      'n = workbook.Connections.Count',
      'For i = 1 To n',
      '    Err.Clear',
      '    Set conn = workbook.Connections(i).OLEDBConnection',
      '    If Err.Number = 0 Then',
      '        Err.Clear',
      '        If InStr(1, conn.Connection, "Mashup", 1) > 0 Then',
      '            mashup = i',
      '            Exit For',
      '        End If',
      '    End If',
      '    Err.Clear',
      'Next',
      '',
      'If mashup = 0 Then',
      '    WScript.Echo "ERROR|4|Ese Excel no tiene consultas de Power Query: no hay nada que sincronizar"',
      '    workbook.Close False',
      '    excelApp.Quit',
      '    WScript.Quit 4',
      'End If',
      '',
      "' Modo SINCRONICO: Refresh bloquea hasta que termina y entrega el",
      "' ERROR REAL de Excel (1004 - [DataSource.Error] ...) en vez de",
      "' quedarse esperando un flag que no existe.",
      'Set conn = workbook.Connections(mashup).OLEDBConnection',
      'bg = conn.BackgroundQuery',
      'Err.Clear',
      'conn.BackgroundQuery = False',
      'If Err.Number <> 0 Then',
      '    WScript.Echo "ERROR|5|No se pudo poner la consulta en modo sincronico: " & Err.Description',
      '    workbook.Close False',
      '    excelApp.Quit',
      '    WScript.Quit 5',
      'End If',
      'Err.Clear',
      '',
      't = Timer',
      'workbook.Connections(mashup).Refresh',
      'If Err.Number <> 0 Then',
      '    det = Err.Number & " - " & Err.Description',
      '    Err.Clear',
      '    conn.BackgroundQuery = bg',
      '    WScript.Echo "ERROR|5|Excel no pudo actualizar la consulta: " & det',
      '    workbook.Close False',
      '    excelApp.Quit',
      '    WScript.Quit 5',
      'End If',
      'Err.Clear',
      '',
      "' El libro del usuario no queda con el refresh en segundo plano.",
      'conn.BackgroundQuery = bg',
      'Err.Clear',
      '',
      'workbook.Save',
      'If Err.Number <> 0 Then',
      '    det = Err.Number & " - " & Err.Description',
      '    WScript.Echo "ERROR|6|No se pudo guardar el archivo: " & det',
      '    workbook.Close False',
      '    excelApp.Quit',
      '    WScript.Quit 6',
      'End If',
      '',
      'workbook.Close',
      'excelApp.Quit',
      '',
      'WScript.Echo "SUCCESS|Power Query actualizado en " & FormatNumber(Timer - t, 1) & " s"',
      'WScript.Quit 0'
    ].join('\r\n');

    fs.writeFile(vbsPath, vbsScript, { encoding: 'utf8' }, function (err) {
      if (err) {
        reject(new Error('No se pudo crear script temporal'));
        return;
      }

      // 📦1259-fix · Los Excel que hay ANTES: el watchdog solo mata los
      // que aparecen con nuestra corrida (el del usuario no se toca).
      const pidsAntes = _pidsExcel();

      const vbsProcess = spawn('cscript.exe', [vbsPath, '//Nologo', filePath, visible ? '1' : '0'], {
        windowsHide: true
      });

      let output = '';
      let errorOutput = '';
      let terminado = false;

      // 📦1259-fix · El watchdog: si el Excel se queda colgado de verdad (un
      // aviso invisible), se corta la corrida en vez de colgar la app.
      const watchdog = setTimeout(function () {
        if (terminado) return;
        terminado = true;
        try { vbsProcess.kill(); } catch (e) { /* ya termino */ }
        _pidsExcel().forEach(function (pid) {
          if (pidsAntes.indexOf(pid) === -1) _matarProceso(pid);
        });
        try { fs.unlinkSync(vbsPath); } catch (e) { /* nada que limpiar */ }
        reject(new Error(
          'Excel se quedo esperando algo que no se ve y no bajo la consulta en ' +
          Math.round(TIMEOUT_REFRESH_SEGUNDOS / 60) + ' minutos. Proba con ' +
          '"Mostrar Excel durante la sincronizacion" para verlo a la vista.'
        ));
      }, TIMEOUT_REFRESH_SEGUNDOS * 1000);

      vbsProcess.stdout.on('data', function (data) {
        const text = data.toString();
        output += text;
        _log(op, 'STDOUT: ' + text.trim(), 'INFO');
      });

      vbsProcess.stderr.on('data', function (data) {
        const text = data.toString();
        errorOutput += text;
        _log(op, 'STDERR: ' + text.trim(), 'ERROR');
      });

      vbsProcess.on('close', function (code) {
        clearTimeout(watchdog);
        if (terminado) return;
        terminado = true;
        try { fs.unlinkSync(vbsPath); } catch (e) { /* nada que limpiar */ }

        const lineas = output.split(/\r?\n/).filter(function (l) { return l.trim(); });
        const linea = lineas.length ? lineas[lineas.length - 1].trim() : '';

        if (code === 0 && linea.indexOf('SUCCESS') === 0) {
          _log(op, 'Actualizacion completada exitosamente: ' + linea, 'INFO');
          resolve({ success: true, message: linea });
          return;
        }

        // 📦1259-fix · Cada codigo dice QUE paso: el error de Excel llega
        // crudo (1004 - [DataSource.Error] ...), no un timeout inventado.
        const m = linea.match(/^ERROR\|(\d+)\|(.*)$/);
        let mensaje;
        if (m) {
          const codigo = Number(m[1]);
          const explicacion = CODIGOS_REFRESH[codigo] || 'Error al actualizar Excel';
          mensaje = explicacion + ': ' + m[2];
        } else {
          const detalle = (errorOutput || linea || ('codigo de error: ' + code)).trim();
          mensaje = 'Error al actualizar Excel: ' + detalle;
        }
        _log(op, 'Error en actualizacion (codigo ' + code + '): ' + mensaje, 'ERROR');
        reject(new Error(mensaje));
      });

      vbsProcess.on('error', function (err) {
        clearTimeout(watchdog);
        if (terminado) return;
        terminado = true;
        reject(new Error('No se pudo ejecutar VBScript: ' + err.message));
      });
    });
  });
}

/**
 * 📦1259 · Las inducciones del Excel, con las MISMAS columnas que se leian
 * antes (cambiar una columna cambia los datos de todas las empresas).
 */
function leerInduccionesDeExcel(filePath) {
  if (!xlsx) return { error: 'No se pudo cargar el lector de Excel (xlsx no esta disponible).' };
  const wb = xlsx.readFile(filePath);
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rawData = xlsx.utils.sheet_to_json(ws, { header: 1 });

  const inducciones = [];
  for (let i = 1; i < rawData.length; i++) {
    const row = rawData[i];
    if (!row) continue;

    const empleado = row[6] ? String(row[6]).trim() : '';
    if (!empleado || empleado === 'Nombre del empleado' || empleado === '') continue;
    if (empleado.toLowerCase().includes('total inducciones')) break;

    let fecha = row[3];
    if (typeof fecha === 'number') {
      const dateCode = xlsx.SSF.parse_date_code(fecha);
      fecha = dateCode.y + '-' + String(dateCode.m).padStart(2, '0') + '-' + String(dateCode.d).padStart(2, '0');
    } else if (fecha instanceof Date) {
      fecha = fecha.toISOString().split('T')[0];
    }

    const rawScore = row[1];
    let numericScore = 0;
    if (typeof rawScore === 'number') {
      numericScore = rawScore;
    } else if (typeof rawScore === 'string') {
      const parsed = parseFloat(rawScore);
      numericScore = isNaN(parsed) ? 0 : parsed;
    }

    let status;
    const colC = row[2] ? row[2].toString().toLowerCase().trim() : '';
    if (colC.indexOf('aprob') !== -1 && colC.indexOf('reprob') === -1) {
      status = 'approved';
    } else if (colC.indexOf('reprob') !== -1) {
      status = 'failed';
    } else {
      status = numericScore >= 20 ? 'approved' : 'failed';
    }

    inducciones.push({
      id: i,
      date: fecha || '',
      year: row[4] || '',
      name: empleado,
      idCard: row[7] || 'N/A',
      position: row[8] || 'N/A',
      gender: row[11] || '',
      score: numericScore,
      status: status
    });
  }

  return { inducciones: inducciones };
}

/**
 * 📦1259 · LA SINCRONIZACION (la que usan el boton y el reloj).
 *
 * Devuelve:
 *   { success: true, data: { registros, hash, fecha }, filePath }
 *   { success: false, error: { code, message } }
 */
async function sincronizarInducciones(params) {
  const p = params || {};
  const empresa = String(p.empresa || '').trim();
  const configPath = p.configPath || null;
  const op = {
    log: p.log,
    visible: !!p.mostrarVentana,
    origen: p.origen === 'manual' ? 'manual' : 'automatico'
  };

  if (!empresa) {
    return {
      success: false,
      error: { code: 'SIN_EMPRESA', message: 'No hay empresa con la que trabajar: abre el 1.1 Induccion y Reinduccion de una empresa.' }
    };
  }

  // El candado: dos refresh sobre el mismo libro se pisan.
  if (_corriendo) {
    return {
      success: false,
      error: { code: 'YA_CORRE', message: 'Ya hay una sincronizacion de inducciones en curso.' }
    };
  }

  const promesa = _correr();
  _corriendo = promesa;
  try {
    return await promesa;
  } finally {
    _corriendo = null;
  }

  async function _correr() {
    const inicioTs = Date.now();
    const progreso = typeof p.progreso === 'function' ? p.progreso : function () {};
    // 📦1259 · El avance viaja con la EMPRESA: la vista abierta de otra
    // empresa tiene que ignorarlo (no puede pintarse el avance de otra).
    const prog = function (fase, pct, mensaje) {
      progreso({ empresa: empresa, fase: fase, pct: pct, mensaje: mensaje });
    };

    // ── Fase 1 · Archivo ────────────────────────────────────────────────────
    prog(1, 5, 'Buscando el Excel de inducciones...');
    _log(op, 'Sincronizando inducciones para: ' + empresa, 'INFO');

    const rootPath = await resolverRaizEmpresa(configPath, empresa);
    if (!rootPath) {
      return {
        success: false,
        error: { code: 'EMPRESA_NO_ENCONTRADA', message: 'Empresa no encontrada' },
        inicioTs: inicioTs
      };
    }

    const encontrado = await buscarArchivoInducciones(rootPath, op);
    if (encontrado.error) {
      return {
        success: false,
        error: { code: 'ARCHIVO_NO_ENCONTRADO', message: encontrado.error },
        inicioTs: inicioTs
      };
    }
    _log(op, 'Archivo Excel encontrado: ' + encontrado.archivo, 'DEBUG');

    // ── Fase 2 · Power Query ────────────────────────────────────────────────
    prog(2, 25, 'Actualizando Google Forms (Power Query)... (lo normal: unos 15 segundos; ' + MINUTOS_REFRESH + ' min es el tope)');
    try {
      await refreshExcelPowerQuery(encontrado.ruta, { visible: op.visible, log: op.log });
    } catch (e) {
      _log(op, 'Fallo el refresh de Power Query: ' + e.message, 'ERROR');
      return {
        success: false,
        error: { code: 'REFRESH_FALLIDO', message: e.message },
        inicioTs: inicioTs,
        finTs: Date.now(),
        filePath: encontrado.ruta
      };
    }

    // ── Fase 3 · Lectura ────────────────────────────────────────────────────
    prog(3, 80, 'Leyendo el archivo actualizado...');
    const leido = leerInduccionesDeExcel(encontrado.ruta);
    if (leido.error) {
      return {
        success: false,
        error: { code: 'LECTURA_FALLIDA', message: leido.error },
        inicioTs: inicioTs,
        finTs: Date.now(),
        filePath: encontrado.ruta
      };
    }

    let stats = null;
    try {
      stats = await fsp.stat(encontrado.ruta);
    } catch (e) {
      stats = null;
    }
    const hash = stats ? (stats.size + '-' + stats.mtimeMs) : '';

    // ── Fase 4 · Datos ──────────────────────────────────────────────────────
    prog(4, 95, 'Guardando el resultado...');
    if (typeof p.invalidarCache === 'function') {
      try { p.invalidarCache(empresa); } catch (e) { /* la cache no tumba la sincronizacion */ }
    }

    const cantidad = leido.inducciones.length;
    _log(op, 'Sincronizacion completada: ' + cantidad + ' registros', 'INFO');

    prog(4, 100, 'Sincronizacion completada.');

    return {
      success: true,
      data: {
        registros: cantidad,
        hash: hash,
        fecha: stats ? new Date(stats.mtime).toISOString() : new Date().toISOString()
      },
      filePath: encontrado.ruta,
      inicioTs: inicioTs,
      finTs: Date.now()
    };
  }
}

module.exports = {
  sincronizarInducciones: sincronizarInducciones,
  refreshExcelPowerQuery: refreshExcelPowerQuery,
  buscarArchivoInducciones: buscarArchivoInducciones,
  resolverRaizEmpresa: resolverRaizEmpresa,
  leerInduccionesDeExcel: leerInduccionesDeExcel,
  FASES: FASES,
  MOD: MOD
};
