'use strict';
/**
 * main/arl-programador.js
 *
 * 📦1246 · La descarga AUTOMATICA del Excel de accidentes de la ARL Colmena.
 *
 * QUE PIDE EL OWNER
 * Que la app baje sola el Excel de la ARL los LUNES y los VIERNES (dos veces
 * por semana), sin que nadie apriete "Descargar Excel de la ARL".
 *
 * QUE REUTILIZA (no se reescribe nada)
 * · La descarga es la MISMA que la del boton: `exportarReporte` del bridge.
 * · La carpeta de destino es la MISMA: la del 3.2.3 de cada empresa
 *   (config.companyPaths), resuelta por el mismo codigo que usa el boton.
 * · El ingreso es el MISMO: con las credenciales cifradas de este equipo
 *   ("Recordar en este equipo"), que el bridge ya sabe usar.
 *
 * DONDE VIVE LA CONFIGURACION
 * En un archivo CHICO y propio (`arl-programacion.json`, al lado del
 * config.json), NO en el config.json: ese pesa 2,4 MB y el reloj lo mira cada
 * minuto. Escribir 2,4 MB cada minuto para leer una hora seria un defecto.
 *
 * QUE NO PUEDE HACER (medido, no supuesto)
 * · La app tiene que estar ABIERTA: si el proceso no esta, no hay reloj. La
 *   corrida que se perdio se recupera al abrir la app (es la MISMA regla,
 *   evaluada mas tarde: "hoy es dia de descarga, ya paso la hora y todavia no
 *   corrio").
 * · Si la ARL pide captcha o segundo factor, la corrida NO puede seguir sola:
 *   el bridge deja la ventana a la vista y avisa. El automatico entra solo con
 *   credenciales; un segundo factor lo detiene (y hay que resolverlo a mano).
 *
 * EL ORDEN DE LAS EMPRESAS
 * Una por una: la ARL tiene UNA sola sesion y UNA sola ventana, asi que dos
 * descargas al tiempo se pisarian. Ademas el portal pide un contrato por
 * vez.
 */

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');

const MOD = 'ARL-PROGRAMADOR';

// 0 = domingo ... 6 = sabado (los indices de Date.getDay()).
const DIAS = ['dom', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab'];

// El valor por defecto que pidio el owner: lunes y viernes a las 9:00 AM.
const DEFAULTS = {
  activa: true,
  dias: [1, 5],
  hora: '09:00',
  // 📦1248 · Por defecto las corridas automaticas no abren ventanas; el owner
  // puede prender "Mostrar las ventanas durante la descarga" desde el panel.
  mostrarVentana: false,
  ultimaCorrida: null
};

const ARCHIVO = 'arl-programacion.json';

/**
 * Normaliza la hora a "HH:MM". Si no es una hora valida, vuelve al valor por
 * defecto: una hora rota no puede dejar la programacion desarmada.
 */
function _normalizarHora(valor) {
  const m = /^(\d{1,2}):(\d{1,2})$/.exec(String(valor === undefined || valor === null ? '' : valor).trim());
  if (!m) return DEFAULTS.hora;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isInteger(h) || !Number.isInteger(min)) return DEFAULTS.hora;
  if (h < 0 || h > 23 || min < 0 || min > 59) return DEFAULTS.hora;
  return (h < 10 ? '0' + h : String(h)) + ':' + (min < 10 ? '0' + min : String(min));
}

/**
 * La configuracion, SIEMPRE con la forma correcta. Un archivo a mano, una
 * version vieja o un valor roto no pueden romper el reloj.
 */
function normalizarConfig(bruto, activaPorDefecto) {
  const base = (bruto && typeof bruto === 'object') ? bruto : {};
  // 📦1253 — El valor por defecto de "activa" lo puede fijar el modulo que
  // usa el reloj: el 3.2.1 empieza APAGADO (el owner lo enciende cuando
  // quiere) y el 3.2.3 sigue como estaba.
  const defectoActiva = (activaPorDefecto === undefined || activaPorDefecto === null)
    ? DEFAULTS.activa
    : !!activaPorDefecto;
  const diasCrudos = Array.isArray(base.dias) ? base.dias : DEFAULTS.dias;
  const dias = [];
  for (const d of diasCrudos) {
    const n = Number(d);
    if (Number.isInteger(n) && n >= 0 && n <= 6 && dias.indexOf(n) < 0) dias.push(n);
  }
  dias.sort(function (a, b) { return a - b; });
  return {
    activa: base.activa === undefined || base.activa === null ? defectoActiva : !!base.activa,
    dias: dias,
    hora: _normalizarHora(base.hora === undefined || base.hora === null ? DEFAULTS.hora : base.hora),
    mostrarVentana: base.mostrarVentana === undefined || base.mostrarVentana === null
      ? DEFAULTS.mostrarVentana
      : !!base.mostrarVentana,
    ultimaCorrida: (base.ultimaCorrida && typeof base.ultimaCorrida === 'object') ? base.ultimaCorrida : null
  };
}

/** "09:00" -> 540. null si la hora no es valida. */
function minutosDeHora(hora) {
  const m = /^(\d{1,2}):(\d{1,2})$/.exec(String(hora === undefined || hora === null ? '' : hora).trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isInteger(h) || !Number.isInteger(min)) return null;
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

/** La fecha local en "YYYY-MM-DD" (la hora local, no la de UTC). */
function claveDia(fecha) {
  const d = (fecha instanceof Date) ? fecha : new Date(fecha);
  if (isNaN(d.getTime())) return '';
  const mes = String(d.getMonth() + 1);
  const dia = String(d.getDate());
  return d.getFullYear() + '-' + (mes.length < 2 ? '0' + mes : mes) + '-' + (dia.length < 2 ? '0' + dia : dia);
}

/** La hora local en "HH:MM". */
function horaCorta(fecha) {
  const d = (fecha instanceof Date) ? fecha : new Date(fecha);
  if (isNaN(d.getTime())) return '';
  const h = String(d.getHours());
  const m = String(d.getMinutes());
  return (h.length < 2 ? '0' + h : h) + ':' + (m.length < 2 ? '0' + m : m);
}

/** Ya se corrio HOY (la marca del dia, en hora local). */
function corrioHoy(config, ahora) {
  const c = normalizarConfig(config);
  const u = c.ultimaCorrida;
  if (!u || !u.fecha) return false;
  return String(u.fecha) === claveDia(ahora);
}

/**
 * Toca correr AHORA. La misma regla sirve para el reloj de cada minuto y para
 * la corrida atrasada al abrir la app:
 *   · esta activa
 *   · hoy es un dia de descarga
 *   · ya paso la hora
 *   · y hoy todavia no se corrio
 */
function debeCorrer(config, ahora) {
  const c = normalizarConfig(config);
  if (!c.activa) return false;
  if (!c.dias.length) return false;
  const d = (ahora instanceof Date) ? ahora : new Date(ahora);
  if (isNaN(d.getTime())) return false;
  if (c.dias.indexOf(d.getDay()) < 0) return false;
  const min = minutosDeHora(c.hora);
  if (min === null) return false;
  if (d.getHours() * 60 + d.getMinutes() < min) return false;
  if (corrioHoy(c, d)) return false;
  return true;
}

/** Cuando va a ser la proxima corrida (null si no hay ninguna). */
function proximaCorrida(config, desde) {
  const c = normalizarConfig(config);
  const min = minutosDeHora(c.hora);
  const base = (desde instanceof Date) ? desde : new Date(desde);
  if (!c.activa || !c.dias.length || min === null || isNaN(base.getTime())) return null;
  for (let i = 0; i < 8; i++) {
    const dia = new Date(base.getTime());
    dia.setDate(dia.getDate() + i);
    dia.setHours(Math.floor(min / 60), min % 60, 0, 0);
    if (c.dias.indexOf(dia.getDay()) < 0) continue;
    if (dia.getTime() <= base.getTime()) continue;
    return dia;
  }
  return null;
}

/**
 * Cuando falta para la proxima corrida (en milisegundos). Sin dias
 * marcados se revisa cada 6 horas (por si el owner los cambia desde la UI).
 */
function esperaHastaLaProxima(config, desde) {
  const c = normalizarConfig(config);
  const base = (desde instanceof Date) ? desde : new Date(desde);
  const p = proximaCorrida(c, base);
  if (!p) return 6 * 60 * 60 * 1000;
  const ms = p.getTime() - base.getTime();
  return ms > 1000 ? ms : 1000;
}

/**
 * El programador. Las dependencias se INYECTAN (carpeta, exportacion,
 * empresas, reloj) para que el test pueda correrlo sin Electron y sin red.
 */
function crearProgramador(opciones) {
  const op = opciones || {};
  const configPath = op.configPath || null;
  // 📦1253 — El modulo que usa el reloj puede cambiar el valor por defecto
  // de "activa" y como se llama la corrida en el log (el 3.2.1 consulta;
  // el 3.2.3 descarga). Sin estas opciones, nada cambia.
  const activaDefecto = (op.activaPorDefecto === undefined || op.activaPorDefecto === null)
    ? DEFAULTS.activa
    : !!op.activaPorDefecto;
  const etiquetaCorrida = op.etiquetaCorrida || 'descarga';
  // 📦1259 · Con que modulo se nombra al reloj en sus mensajes (el 3.2.3 y
  // el 3.2.1 no cambian: sin esta opcion sigue siendo "la ARL").
  const etiquetaModulo = op.etiquetaModulo || 'la ARL';
  const etiquetaCarpeta = op.etiquetaCarpeta || 'carpeta 3.2.3';
  // 📦1253 · El 3.2.1 no baja archivos: no hay carpeta que preparar.
  const sinCarpeta = !!op.sinCarpeta;
  const archivo = op.archivo || (configPath ? path.join(path.dirname(configPath), ARCHIVO) : null);
  const resolverCarpetaArl = op.resolverCarpetaArl || (async function () { return null; });
  const exportar = op.exportar || (async function () { return { success: false, error: { code: 'SIN_EXPORTADOR', message: 'No hay exportador.' } }; });
  const preparar = op.preparar || function () {};
  const notificar = op.notificar || function () {};
  const log = op.log || function (msg) { console.log('[' + MOD + '] ' + msg); };
  const cerrarPortal = op.cerrarPortal || function () {};
  // 📦1246 · El reloj de cada empresa se puede acortar (el test lo hace:
  // 9 minutos de espera no son un test).
  const timeoutEmpresa = op.timeoutEmpresa || TIMEOUT_EMPRESA_MS;
  const ahora = op.ahora || function () { return new Date(); };
  // 📦1254 — El main guarda el resultado basico por empresa cuando termina
  // una corrida automatica (aunque la vista del 3.2.3 este cerrada). El
  // cable lo inyecta main.js con el almacen de la ultima descarga.
  const guardarResultadoEmpresa = op.guardarResultadoEmpresa || null;
  // 📦1256 · Un reloj que no tiene con quien trabajar NO puede dar la corrida
  // por buena (0 empresas, 0 OK): lo dice y no deja una "ultima corrida"
  // exitosa. El 3.2.3 no cambia: sin esta opcion, el reloj sigue igual.
  const sinEmpresasEsError = !!op.sinEmpresasEsError;
  const errorSinEmpresas = op.errorSinEmpresas || {
    code: 'SIN_EMPRESA',
    message: 'No hay empresa con la que trabajar.'
  };

  let reloj = null;
  let arrancado = false;
  let corriendo = false;

  // La config se lee UNA vez por corrida (pesa 2,4 MB).
  let configCache = null;
  async function _leerConfig() {
    if (configCache) return configCache;
    if (!configPath) return null;
    try {
      configCache = JSON.parse(await fsp.readFile(configPath, 'utf8'));
    } catch (e) {
      log('no se pudo leer la config: ' + e.message);
      configCache = null;
    }
    return configCache;
  }
  /** Las empresas de la config (las que tienen `root`). */
  async function _empresasDeLaConfig() {
    const cfg = await _leerConfig();
    const paths = (cfg && cfg.companyPaths) || {};
    return Object.keys(paths).filter(function (k) { return paths[k] && paths[k].root; });
  }
  /**
   * 📦1246 · El NIT de la empresa (config.companyPaths[key].nit): es la
   * PRUEBA OBJETIVA de que el contrato del portal es el de esta empresa.
   * Si la empresa no tiene NIT en la config, se devuelve null y la
   * comprobacion se salta (la compara el nombre).
   */
  async function _nitDeEmpresa(empresa) {
    const cfg = await _leerConfig();
    const paths = (cfg && cfg.companyPaths) || {};
    const p = paths[empresa];
    return (p && p.nit) ? String(p.nit) : null;
  }
  const leerEmpresas = op.leerEmpresas || _empresasDeLaConfig;
  const nitDeEmpresa = op.nitDeEmpresa || _nitDeEmpresa;

  async function leer() {
    if (!archivo) return normalizarConfig(null, activaDefecto);
    try {
      const crudo = await fsp.readFile(archivo, 'utf8');
      return normalizarConfig(JSON.parse(crudo), activaDefecto);
    } catch (e) {
      // Todavia no hay archivo: es el valor por defecto, no un error.
      return normalizarConfig(null, activaDefecto);
    }
  }

  async function guardar(cfg) {
    if (!archivo) return false;
    const tmp = archivo + '.tmp';
    try {
      await fsp.writeFile(tmp, JSON.stringify(normalizarConfig(cfg, activaDefecto), null, 2), 'utf8');
      await fsp.rename(tmp, archivo);
      return true;
    } catch (e) {
      log('no se pudo guardar la programacion: ' + e.message);
      try { await fsp.unlink(tmp); } catch (e2) { /* nada que limpiar */ }
      return false;
    }
  }

  /**
   * La corrida: una empresa por vez. Si una falla, las otras siguen (un
   * contrato que no esta en el portal no puede tumbar la corrida de las demas).
   */
  // 📦1256 · Con `empresas` se corre SOLO para esas (el "Consultar ahora"
  // del 3.2.1 manda la empresa con la que se esta trabajando). Sin el
  // segundo argumento, el reloj usa las suyas (el 3.2.3 no cambia).
  async function correr(motivo, empresasPedidas) {
    if (corriendo) {
      return { success: false, error: { code: 'YA_CORRE', message: 'Ya hay una ' + etiquetaCorrida + ' de ' + etiquetaModulo + ' en curso.' } };
    }
    corriendo = true;
    try {
      const cfg = await leer();
      const empresas = (Array.isArray(empresasPedidas) && empresasPedidas.length)
        ? empresasPedidas.map(function (e) { return String(e || ''); }).filter(Boolean)
        : await leerEmpresas();
      // 📦1256 · Sin empresas no hay corrida: se avisa y NO se deja una
      // "ultima corrida" exitosa con 0 empresas.
      if (sinEmpresasEsError && (!empresas || !empresas.length)) {
        const aviso = {
          code: errorSinEmpresas.code || 'SIN_EMPRESA',
          message: errorSinEmpresas.message || 'No hay empresa con la que trabajar.'
        };
        log('no hay empresa con la que trabajar: la ' + etiquetaCorrida + ' no corre');
        const corrida = {
          fecha: claveDia(ahora()),
          hora: horaCorta(ahora()),
          motivo: motivo || 'programada',
          empresas: 0,
          ok: 0,
          resultados: [],
          error: aviso
        };
        cfg.ultimaCorrida = corrida;
        await guardar(cfg);
        notificar(corrida);
        return { success: false, error: aviso, data: corrida };
      }
      const resultados = [];
      for (const empresa of empresas) {
        let res;
        let inicioEmpresa = Date.now();
        try {
          // 📦1253 · Sin carpeta no hay nada que preparar (el 3.2.1 no
          // baja archivos: solo consulta). El 3.2.3 sigue igual.
          if (!sinCarpeta) {
            const carpeta = await resolverCarpetaArl(empresa);
            if (!carpeta) {
              // 📦1246 — Sin carpeta 3.2.3 no hay donde dejar el Excel: la
              // empresa se SALTA. No es una falla de la descarga (la corrida
              // corre para las que si tienen carpeta).
              log('  ' + empresa + ': saltada (sin ' + etiquetaCarpeta + ')');
              continue;
            }
            // La carpeta de destino se prepara ANTES de exportar: asi el
            // archivo no se va al Descargas de Windows. 📦1247: se pasa la
            // empresa dueña de la descarga para que el aviso al renderer
            // diga de quién es y la vista abierta de otra empresa lo ignore.
            preparar(carpeta, 'excel-accidentes-arl', empresa);
          }
          // 📦1246 · Se pasa el NIT de la empresa: el bridge lo compara con
          // el Nit del contrato del portal y NO descarga si no coinciden
          // (el archivo seria de otra empresa).
          const nit = await nitDeEmpresa(empresa);
          inicioEmpresa = Date.now();
          const r = await _conTimeout(exportar({
            empresa: empresa,
            silencioso: true,
            // 📦1248 · La visibilidad de las ventanas es independiente del
            // modo silencioso: automatizar sigue igual (sesion, cierre,
            // origen) pero la ventana puede quedar a la vista si el owner lo pidio.
            mostrarVentana: !!cfg.mostrarVentana,
            // 📦1256 — El origen REAL de la corrida: la vista del 3.2.1
            // muestra "manual" en "Consultar ahora" / "Consultar en la ARL"
            // y "automatico" en la corrida del reloj.
            origen: motivo === 'manual' ? 'manual' : 'automatico',
            nit: nit
          }), timeoutEmpresa, empresa);
          if (r && r.success) {
            const d = r.data || {};
            res = { ok: true, mensaje: d.nombre || d.ruta || 'Excel descargado', codigo: '' };
          } else {
            const err = (r && r.error) || {};
            res = { ok: false, mensaje: err.message || 'No se pudo descargar', codigo: err.code || '' };
          }
        } catch (e) {
          res = { ok: false, mensaje: e.message, codigo: 'ERROR' };
        }
        // 📦1246 — Una pausa breve entre empresas: la ventana del portal
        // de la empresa anterior todavia se esta cerrando y la siguiente
        // abre la suya (una ventana que se cierra no se pisa con otra).
        await _sleep(1500);
        resultados.push({ empresa: empresa, ok: res.ok, mensaje: res.mensaje, codigo: res.codigo || '' });
        log('  ' + empresa + ': ' + (res.ok ? 'OK' : 'FALLO') + ' — ' + res.mensaje);
        // 📦1254 — El resultado de esta empresa queda guardado tambien desde
        // el main: si la vista del 3.2.3 no esta abierta, al abrirla se ve
        // igual como termino la ultima descarga. Un fallo al guardar no tumba
        // la corrida de las demas empresas.
        if (typeof guardarResultadoEmpresa === 'function') {
          try {
            await guardarResultadoEmpresa(empresa, {
              ok: res.ok,
              mensaje: res.mensaje,
              codigo: res.codigo || '',
              motivo: motivo || 'programada',
              inicioTs: inicioEmpresa,
              finTs: Date.now()
            });
          } catch (e) {
            log('no se pudo guardar la ultima descarga de ' + empresa + ': ' + e.message);
          }
        }
      }
      // 📦1246 — Al terminar la corrida se cierra la ventana del portal.
      // Durante la corrida se queda viva: la reutiliza cada empresa (con
      // su sesion), que es lo que hace que una sola empresa trabada no
      // pueda colgarla toda.
      try {
        if (typeof cerrarPortal === 'function') cerrarPortal();
      } catch (e) { /* noop */ }
      const corrida = {
        fecha: claveDia(ahora()),
        hora: horaCorta(ahora()),
        motivo: motivo || 'programada',
        empresas: resultados.length,
        ok: resultados.filter(function (r) { return r.ok; }).length,
        resultados: resultados
      };
      cfg.ultimaCorrida = corrida;
      await guardar(cfg);
      notificar(corrida);
      return { success: true, data: corrida };
    } catch (e) {
      log('error en la corrida: ' + e.message);
      return { success: false, error: { code: 'ERROR_CORRIDA', message: e.message } };
    } finally {
      corriendo = false;
    }
  }

  /**
   * El reloj: DUERME hasta la proxima corrida. No hay chequeo cada minuto:
   * entre una corrida y la otra la app no lee un archivo, no mira el reloj y
   * no toca la red. Al despertar mira si toca, corre si toca y se vuelve a
   * dormir hasta la siguiente.
   *
   * La corrida atrasada sale de aqui: si el PC estaba dormido o la app
   * cerrada, el temporizador dispara al despertar y la regla decide.
   */
  async function tick() {
    let cfg = null;
    try {
      cfg = await leer();
      if (debeCorrer(cfg, ahora())) {
        const d = ahora();
        log('toca la ' + etiquetaCorrida + ' programada (' + DIAS[d.getDay()] + ' ' + cfg.hora + ')');
        await correr('programada');
      }
    } catch (e) {
      log('error en el reloj: ' + e.message);
    }
    programarSiguiente(cfg);
    return true;
  }

  /** Programa el proximo despertar: el dia y la hora que tocan. */
  function programarSiguiente(cfg) {
    if (reloj) { clearTimeout(reloj); reloj = null; }
    const espera = esperaHastaLaProxima(cfg, ahora());
    reloj = setTimeout(function () { tick(); }, espera);
    return espera;
  }

  function iniciar() {
    if (arrancado) return;
    arrancado = true;
    log('reloj iniciado: duerme hasta la proxima corrida');
    // El primer despertar: si hoy es dia de descarga y ya paso la hora, esta
    // es la corrida atrasada (la app estaba cerrada a la hora).
    tick();
  }

  function detener() {
    arrancado = false;
    if (reloj) { clearTimeout(reloj); reloj = null; }
  }

  async function estado() {
    const cfg = await leer();
    let empresas = [];
    try { empresas = await leerEmpresas(); } catch (e) { empresas = []; }
    // 📦1248 · La próxima corrida (para el botón del 3.2.3 en reposo).
    const proxima = proximaCorrida(cfg, ahora());
    return {
      success: true,
      data: {
        activa: cfg.activa,
        dias: cfg.dias,
        hora: cfg.hora,
        mostrarVentana: cfg.mostrarVentana,
        empresas: empresas,
        ultimaCorrida: cfg.ultimaCorrida,
        corriendo: corriendo,
        proxima: proxima ? proxima.toISOString() : null
      }
    };
  }

  async function guardarDesde(params) {
    const cfg = await leer();
    const p = params || {};
    const nuevo = normalizarConfig({
      activa: p.activa === undefined || p.activa === null ? cfg.activa : !!p.activa,
      dias: p.dias === undefined || p.dias === null ? cfg.dias : p.dias,
      hora: p.hora === undefined || p.hora === null ? cfg.hora : p.hora,
      mostrarVentana: p.mostrarVentana === undefined || p.mostrarVentana === null
        ? cfg.mostrarVentana
        : !!p.mostrarVentana,
      ultimaCorrida: cfg.ultimaCorrida
    }, activaDefecto);
    await guardar(nuevo);
    // El reloj se rearma con la config nueva: el proximo despertar es el dia
    // y la hora que el owner acaba de dejar.
    if (arrancado) programarSiguiente(nuevo);
    // 📦1248 · También se devuelve la próxima corrida (el botón la muestra).
    const proxima = proximaCorrida(nuevo, ahora());
    return {
      success: true,
      data: {
        activa: nuevo.activa,
        dias: nuevo.dias,
        hora: nuevo.hora,
        mostrarVentana: nuevo.mostrarVentana,
        proxima: proxima ? proxima.toISOString() : null
      }
    };
  }

  return {
    leer: leer,
    guardar: guardar,
    estado: estado,
    correr: correr,
    tick: tick,
    iniciar: iniciar,
    detener: detener,
    guardarDesde: guardarDesde,
    archivo: archivo
  };
}

/**
 * 📦1246 · Una empresa no puede colgarse para siempre: el export se
 * racinga contra un reloj. Si se vence, esa empresa cuenta como FALLA y
 * la corrida sigue con la siguiente (una sola empresa trabada no puede
 * dejar sin descargar a todas las demas).
 */
const TIMEOUT_EMPRESA_MS = 9 * 60 * 1000;

/** Una pausa corta (ms). */
function _sleep(ms) {
  return new Promise(function (resolver) { setTimeout(resolver, ms); });
}

function _conTimeout(promesa, ms, etiqueta) {
  let temporizador = null;
  const reloj = new Promise(function (resolver) {
    temporizador = setTimeout(function () {
      resolver({
        success: false,
        error: {
          code: 'TIMEOUT_EMPRESA',
          message: 'La empresa ' + etiqueta + ' no termino a tiempo.'
        }
      });
    }, ms);
  });
  return Promise.race([promesa, reloj]).finally(function () {
    if (temporizador) clearTimeout(temporizador);
  });
}

/**
 * Registra los canales IPC y arranca el reloj. El `require('electron')` va
 * DENTRO de la funcion: este modulo se carga tambien desde los tests, que
 * mockean electron (mismo cuidado que arl-credentials.js).
 */
function registrarProgramadorArl(app, opciones) {
  const electron = require('electron');
  const ipcMain = electron.ipcMain;
  const prog = crearProgramador(opciones);

  ipcMain.handle('arl:programacion-estado', async function () {
    return await prog.estado();
  });

  ipcMain.handle('arl:programacion-guardar', async function (event, params) {
    return await prog.guardarDesde(params || {});
  });

  ipcMain.handle('arl:programacion-correr', async function () {
    return await prog.correr('manual');
  });

  prog.iniciar();
  return prog;
}

module.exports = {
  crearProgramador: crearProgramador,
  registrarProgramadorArl: registrarProgramadorArl,
  normalizarConfig: normalizarConfig,
  minutosDeHora: minutosDeHora,
  claveDia: claveDia,
  horaCorta: horaCorta,
  corrioHoy: corrioHoy,
  debeCorrer: debeCorrer,
  proximaCorrida: proximaCorrida,
  esperaHastaLaProxima: esperaHastaLaProxima,
  DEFAULTS: DEFAULTS,
  DIAS: DIAS,
  ARCHIVO: ARCHIVO
};
