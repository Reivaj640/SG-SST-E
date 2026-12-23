'use strict';
/**
 * main/furat-programador.js
 *
 * 📦1253 — La consulta AUTOMATICA de los accidentes de trabajo SIN RADICAR
 * (submodulo 3.2.1 · Reportes de Accidentes).
 *
 * QUE PIDE EL OWNER
 * Que el 3.2.1 tenga "opciones de configuracion para la automatizacion",
 * como la referencia (el 3.2.3): un boton de engranaje con la misma
 * configuracion (prender la automatizacion, mostrar las ventanas, los dias,
 * la hora, "Consultar ahora" y "Guardar").
 *
 * QUE REUTILIZA (no se reescribe nada)
 * · El RELOJ es el MISMO modulo del 3.2.3 (`main/arl-programador.js`): las
 *   mismas reglas (activa, dias, hora, la corrida atrasada al abrir la app,
 *   el duerme hasta la proxima). Solo cambian tres cosas inyectadas: el
 *   archivo donde vive la configuracion, el valor por defecto (APAGADO: el
 *   owner enciende la automatizacion cuando quiere) y como se llama la
 *   corrida en el log.
 * · La CONSULTA es la MISMA que hace el boton del 3.2.1: `consultarAccidentes-
 *   SinRadicar` del puente de la ARL (misma sesion, mismo contrato de la
 *   empresa con la que se esta trabajando, mismo chequeo de NIT).
 *
 * QUE GUARDA
 * El resultado de la corrida, por empresa, en `furat-sin-radicados.json`
 * (al lado del config.json). Asi el 3.2.1, al abrirse, muestra la ultima
 * consulta de esa empresa sin tener que pegarle a la ARL.
 *
 * QUE NO PUEDE HACER (medido, no supuesto)
 * · La app tiene que estar ABIERTA: si el proceso no esta, no hay reloj. La
 *   corrida que se perdio se recupera al abrir la app (es la MISMA regla del
 *   3.2.3, evaluada mas tarde).
 * · Si la ARL pide captcha o segundo factor, la corrida NO puede seguir sola:
 *   el puente deja la ventana a la vista y avisa.
 * · Sin empresa registrada no hay consulta: el reloj no puede adivinar con
 *   que empresa se esta trabajando.
 */

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { crearProgramador } = require('./arl-programador');

const MOD = 'FURAT-PROGRAMADOR';

// La configuracion del reloj (CHICA, propia: el config.json pesa 2,4 MB).
const ARCHIVO = 'furat-programacion.json';
// El resultado de la consulta por empresa (tambien chico).
const ARCHIVO_DATOS = 'furat-sin-radicados.json';

// Los canales IPC del 3.2.1 (propios: no tocan los del 3.2.3).
const PREFIJO = 'furat:programacion';

/**
 * El programador del 3.2.1: el MISMO reloj del 3.2.3 con la consulta de los
 * accidentes sin radicar y con su propio archivo.
 */
function crearProgramadorFurat(opciones) {
  const op = opciones || {};
  const configPath = op.configPath || null;
  const dir = configPath ? path.dirname(configPath) : null;
  const archivo = op.archivo || (dir ? path.join(dir, ARCHIVO) : null);
  const archivoDatos = op.archivoDatos || (dir ? path.join(dir, ARCHIVO_DATOS) : null);
  const consultar = op.consultar || (async function () {
    return { success: false, error: { code: 'SIN_CONSULTA', message: 'No hay consulta a la ARL.' } };
  });
  const cerrarPortal = op.cerrarPortal || function () {};
  const log = op.log || function (msg) { console.log('[' + MOD + '] ' + msg); };
  const notificar = op.notificar || function () {};

  // ── El archivo de datos: la empresa con la que se trabaja y el resultado
  //    de la ultima consulta de cada empresa. ────────────────────────────────
  async function _leerDatos() {
    if (!archivoDatos) return null;
    try {
      return JSON.parse(await fsp.readFile(archivoDatos, 'utf8'));
    } catch (e) {
      return null;   // todavia no hay archivo: no es un error
    }
  }

  // 📦1256 · Las escrituras van UNA A LA VEZ: leer-modificar-escribir con
  // el mismo .tmp se pisa si dos guardados coinciden (la empresa que
  // registra la vista y el resultado de una corrida).
  let _cola = Promise.resolve();
  function _enSerie(fn) {
    const sig = _cola.then(fn, fn);
    _cola = sig.catch(function () { /* la cola no se rompe por un fallo */ });
    return sig;
  }

  async function _escribirDatos(crud) {
    if (!archivoDatos) return false;
    const tmp = archivoDatos + '.tmp';
    try {
      await fsp.writeFile(tmp, JSON.stringify(crud, null, 2), 'utf8');
      await fsp.rename(tmp, archivoDatos);
      return true;
    } catch (e) {
      log('no se pudo guardar el archivo de la consulta: ' + e.message);
      try { await fsp.unlink(tmp); } catch (e2) { /* nada que limpiar */ }
      return false;
    }
  }

  /** La ultima consulta de una empresa (null si nunca se consulto). */
  async function leerConsulta(empresa) {
    const crud = await _leerDatos();
    if (!crud || !crud.empresas) return null;
    return crud.empresas[String(empresa || '')] || null;
  }

  /** Guardar el resultado de una consulta (por empresa). */
  async function guardarConsulta(empresa, datos) {
    return await _enSerie(async function () {
      const crud = (await _leerDatos()) || {};
      crud.empresas = crud.empresas || {};
      crud.empresas[String(empresa || '')] = {
        fecha: new Date().toISOString(),
        datos: datos || {}
      };
      return await _escribirDatos(crud);
    });
  }

  /** La empresa con la que se esta trabajando (la que el 3.2.1 le dice). */
  async function leerEmpresa() {
    const crud = await _leerDatos();
    return (crud && crud.empresa) ? String(crud.empresa) : '';
  }

  /** Registrar la empresa con la que se esta trabajando. */
  async function guardarEmpresa(empresa) {
    const nombre = String(empresa || '').trim();
    if (!nombre) return '';
    return await _enSerie(async function () {
      const crud = (await _leerDatos()) || {};
      crud.empresa = nombre;
      await _escribirDatos(crud);
      return nombre;
    });
  }

  // ── El reloj ─────────────────────────────────────────────────────────────
  const prog = crearProgramador({
    archivo: archivo,
    // 📦1253 · El 3.2.1 empieza APAGADO: la automatizacion la enciende el
    // owner desde el panel (no se activa sola la primera vez).
    activaPorDefecto: false,
    etiquetaCorrida: 'consulta',
    etiquetaCarpeta: 'empresa registrada',
    // El 3.2.1 no descarga archivos: no hay carpeta que preparar.
    sinCarpeta: true,
    leerEmpresas: async function () {
      const empresa = await leerEmpresa();
      return empresa ? [empresa] : [];
    },
    exportar: async function (params) {
      const empresa = String(params.empresa || '');
      if (!empresa) {
        return {
          success: false,
          error: { code: 'SIN_EMPRESA', message: 'No hay empresa con la que trabajar: abre el 3.2.1 de una empresa.' }
        };
      }
      const res = await consultar({
        empresa: empresa,
        silencioso: true,
        mostrarVentana: !!params.mostrarVentana,
        origen: params.origen === 'manual' ? 'manual' : 'automatico'
      });
      if (!res || !res.success) {
        const err = (res && res.error) || {};
        return {
          success: false,
          error: {
            code: err.code || 'ERROR_CONSULTA',
            message: err.message || 'No se pudo consultar la ARL.'
          }
        };
      }
      const d = res.data || {};
      const n = Array.isArray(d.items) ? d.items.length : 0;
      await guardarConsulta(empresa, d);
      return {
        success: true,
        data: {
          nombre: n + (n === 1 ? ' accidente sin radicar' : ' accidentes sin radicar'),
          cantidad: n,
          empresa: empresa
        }
      };
    },
    cerrarPortal: cerrarPortal,
    // 📦1256 · La ultima corrida se guarda CON su error (el 3.2.1 la
    // muestra al abrirse, como el 3.2.3 con la descarga).
    guardarResultadoEmpresa: op.guardarResultadoEmpresa || null,
    // 📦1256 · Sin empresa NO hay corrida: no se deja una "ultima corrida"
    // exitosa con 0 empresas.
    sinEmpresasEsError: op.sinEmpresasEsError !== false,
    errorSinEmpresas: op.errorSinEmpresas || {
      code: 'SIN_EMPRESA',
      message: 'No hay empresa con la que trabajar: abre el 3.2.1 de una empresa.'
    },
    log: log,
    notificar: notificar
  });

  return {
    prog: prog,
    archivo: archivo,
    archivoDatos: archivoDatos,
    leerEmpresa: leerEmpresa,
    guardarEmpresa: guardarEmpresa,
    leerConsulta: leerConsulta,
    guardarConsulta: guardarConsulta
  };
}

/**
 * Registra los canales IPC del 3.2.1 y arranca el reloj.
 *
 * · `furat:programacion-estado`   → la configuracion + la proxima corrida.
 * · `furat:programacion-guardar`  → guarda (activa, dias, hora, ventanas).
 * · `furat:programacion-correr`   → corre AHORA (la empresa registrada).
 * · `furat:programacion-empresa`  → registra la empresa con la que se trabaja.
 * · `furat:sin-radicar-ultimo`    → la ultima consulta de una empresa.
 */
function registrarProgramadorFurat(app, opciones) {
  const electron = require('electron');
  const ipcMain = electron.ipcMain;
  const furat = crearProgramadorFurat(opciones || {});
  const prog = furat.prog;

  ipcMain.handle(PREFIJO + '-estado', async function () {
    const estado = await prog.estado();
    const data = (estado && estado.data) || {};
    data.empresa = await furat.leerEmpresa();
    return { success: true, data: data };
  });

  ipcMain.handle(PREFIJO + '-guardar', async function (event, params) {
    return await prog.guardarDesde(params || {});
  });

  ipcMain.handle(PREFIJO + '-correr', async function (event, params) {
    const p = params || {};
    // 📦1256 · La empresa del PEDIDO manda: la vista dice con cual esta
    // trabajando y el main no adivina (ni corre con la de otra empresa).
    const pedida = String(p.empresa || '').trim();
    const empresa = pedida || (await furat.leerEmpresa());
    if (!empresa) {
      return {
        success: false,
        error: {
          code: 'SIN_EMPRESA',
          message: 'No hay empresa con la que trabajar: abre el 3.2.1 de una empresa.'
        }
      };
    }
    if (pedida) await furat.guardarEmpresa(pedida);
    return await prog.correr('manual', [empresa]);
  });

  ipcMain.handle(PREFIJO + '-empresa', async function (event, params) {
    const p = params || {};
    const empresa = await furat.guardarEmpresa(p.empresa);
    return { success: true, data: { empresa: empresa } };
  });

  ipcMain.handle('furat:sin-radicar-ultimo', async function (event, params) {
    const p = params || {};
    const empresa = String(p.empresa || (await furat.leerEmpresa()) || '');
    const ultima = await furat.leerConsulta(empresa);
    return {
      success: true,
      data: { empresa: empresa, ultima: ultima || null }
    };
  });

  prog.iniciar();
  return furat;
}

module.exports = {
  crearProgramadorFurat: crearProgramadorFurat,
  registrarProgramadorFurat: registrarProgramadorFurat,
  PREFIJO: PREFIJO,
  ARCHIVO: ARCHIVO,
  ARCHIVO_DATOS: ARCHIVO_DATOS
};
