'use strict';
/**
 * main/inducciones-programador.js
 *
 * 📦1259 — La sincronizacion AUTOMATICA de las inducciones (1.1 Induccion y
 * Reinduccion).
 *
 * QUE PIDE EL OWNER
 * Que el 1.1 tenga la misma automatizacion estructurada del 3.2.3 y del 3.2.1:
 * un boton con el engranaje, el interruptor, los dias, la hora, "Sincronizar
 * ahora" y "Guardar". Y que el boton "Sincronizar" de la topbar siga
 * sincronizando con un clic (gana el engranaje al lado).
 *
 * QUE REUTILIZA (no se reescribe nada)
 * · El RELOJ es el MISMO modulo del 3.2.3 (`main/arl-programador.js`): las
 *   mismas reglas (activa, dias, hora, la corrida atrasada al abrir la app, el
 *   duerme hasta la proxima). Solo cambian las cosas inyectadas: el archivo
 *   donde vive la configuracion, el valor por defecto (APAGADO: el owner
 *   enciende la automatizacion cuando quiere), como se llama la corrida en el
 *   log y con que modulo se nombra.
 * · La SINCRONIZACION es la MISMA que hace el boton (`main/inducciones-sync.js`):
 *   el refresh de Power Query y la lectura del Excel. No hay un segundo camino.
 *
 * QUE GUARDA
 * El resultado de la corrida, por empresa, en `inducciones-ultima-sync.json`
 * (al lado del `config.json`), con su error: al abrir el 1.1 se ve como
 * termino la ultima sincronizacion.
 *
 * QUE NO PUEDE HACER (medido, no supuesto)
 * · La app tiene que estar ABIERTA: si el proceso no esta, no hay reloj. La
 *   corrida que se perdio se recupera al abrir la app (es la MISMA regla del
 *   3.2.3, evaluada mas tarde).
 * · La sincronizacion necesita EXCEL instalado en este equipo (por COM) y que
 *   las credenciales del Power Query esten vivas: si no, la corrida falla y se
 *   ve el error real.
 * · Sin empresa registrada no hay corrida: el reloj no adivina con que empresa
 *   se esta trabajando.
 */

const path = require('path');
const { crearProgramador } = require('./arl-programador');

const MOD = 'INDUCCIONES-PROGRAMADOR';

// La configuracion del reloj (CHICA, propia: el config.json pesa 2,4 MB).
const ARCHIVO = 'inducciones-programacion.json';

// Los canales IPC del 1.1 (propios: no tocan los del 3.2.3 ni los del 3.2.1).
const PREFIJO = 'inducciones:programacion';

/**
 * El programador del 1.1: el MISMO reloj del 3.2.3 con la sincronizacion de las
 * inducciones y con su propio archivo.
 */
function crearProgramadorInducciones(opciones) {
  const op = opciones || {};
  const configPath = op.configPath || null;
  const dir = configPath ? path.dirname(configPath) : null;
  const archivo = op.archivo || (dir ? path.join(dir, ARCHIVO) : null);
  const sincronizar = op.sincronizar || (async function () {
    return { success: false, error: { code: 'SIN_SYNC', message: 'No hay sincronizacion.' } };
  });
  const leerEmpresa = op.leerEmpresa || (async function () { return ''; });
  const guardarEmpresa = op.guardarEmpresa || (async function () { return ''; });
  const guardarResultado = op.guardarResultadoEmpresa || null;
  const invalidarCache = op.invalidarCache || function () {};
  const log = op.log || function (msg) { console.log('[' + MOD + '] ' + msg); };
  // 📦1259 · El log de la SINCRONIZACION es aparte del del reloj: son dos
  // cosas distintas (una corre el reloj, la otra corre el Excel).
  const logSync = op.logSync || log;
  const notificar = op.notificar || function () {};
  const progreso = op.progreso || function () {};

  // 📦1259 · El hash y la cantidad de la ultima sincronizacion EXITOSA de cada
  // empresa: el reloj no los pasa al que guarda el resultado, asi que se
  // guardan aca (por empresa, para no mezclarlos).
  const _ultimo = {};

  const prog = crearProgramador({
    archivo: archivo,
    // 📦1259 · El 1.1 arranca APAGADO: la automatizacion la enciende el owner
    // desde el panel (no se activa sola la primera vez).
    activaPorDefecto: false,
    etiquetaCorrida: 'sincronización',
    etiquetaCarpeta: 'carpeta de inducciones',
    // 📦1259 · Con un modulo propio, el mensaje de "ya hay una corrida en
    // curso" no puede decir "de la ARL".
    etiquetaModulo: 'las inducciones',
    // El 1.1 no baja archivos: el Excel ya esta en su sitio.
    sinCarpeta: true,
    leerEmpresas: async function () {
      const empresa = await leerEmpresa();
      return empresa ? [empresa] : [];
    },
    exportar: async function (params) {
      const p = params || {};
      const empresa = String(p.empresa || '');
      if (!empresa) {
        return {
          success: false,
          error: {
            code: 'SIN_EMPRESA',
            message: 'No hay empresa con la que trabajar: abre el 1.1 Inducción y Reinducción de una empresa.'
          }
        };
      }
      const res = await sincronizar({
        empresa: empresa,
        // El interruptor del panel es "mostrar Excel": viaja con el nombre del
        // reloj (mostrarVentana) y la sincronizacion lo traduce.
        mostrarVentana: !!p.mostrarVentana,
        origen: p.origen === 'manual' ? 'manual' : 'automatico',
        configPath: configPath,
        invalidarCache: invalidarCache,
        progreso: progreso,
        log: logSync
      });
      if (!res || !res.success) {
        const err = (res && res.error) || {};
        return {
          success: false,
          error: {
            code: err.code || 'ERROR_SYNC',
            message: err.message || 'No se pudo sincronizar.'
          }
        };
      }
      const d = res.data || {};
      const n = Number(d.registros || 0);
      _ultimo[empresa] = { hash: d.hash || '', registros: n };
      return {
        success: true,
        data: {
          nombre: n + (n === 1 ? ' registro sincronizado' : ' registros sincronizados'),
          cantidad: n,
          empresa: empresa
        }
      };
    },
    cerrarPortal: function () {},
    guardarResultadoEmpresa: function (empresa, res) {
      if (typeof guardarResultado !== 'function') return Promise.resolve(false);
      const extra = (_ultimo[empresa] && res && res.ok)
        ? { hash: _ultimo[empresa].hash, cantidad: _ultimo[empresa].registros }
        : {};
      return guardarResultado(empresa, Object.assign({}, res || {}, extra));
    },
    // 📦1259 · Sin empresa NO hay corrida: no se deja una "ultima corrida"
    // exitosa con 0 empresas.
    sinEmpresasEsError: true,
    errorSinEmpresas: {
      code: 'SIN_EMPRESA',
      message: 'No hay empresa con la que trabajar: abre el 1.1 Inducción y Reinducción de una empresa.'
    },
    log: log,
    notificar: notificar
  });

  return {
    prog: prog,
    archivo: archivo,
    leerEmpresa: leerEmpresa,
    guardarEmpresa: guardarEmpresa
  };
}

/**
 * Registra los canales IPC del 1.1 y arranca el reloj.
 *
 * · `inducciones:programacion-estado`   → la configuracion + la proxima corrida.
 * · `inducciones:programacion-guardar`  → guarda (activa, dias, hora, Excel).
 * · `inducciones:programacion-correr`   → corre AHORA (la empresa registrada).
 * · `inducciones:programacion-empresa`  → registra la empresa con la que se trabaja.
 */
function registrarProgramadorInducciones(app, opciones) {
  const electron = require('electron');
  const ipcMain = electron.ipcMain;
  const ind = crearProgramadorInducciones(opciones || {});
  const prog = ind.prog;

  ipcMain.handle(PREFIJO + '-estado', async function () {
    const estado = await prog.estado();
    const data = (estado && estado.data) || {};
    data.empresa = await ind.leerEmpresa();
    return { success: true, data: data };
  });

  ipcMain.handle(PREFIJO + '-guardar', async function (event, params) {
    return await prog.guardarDesde(params || {});
  });

  ipcMain.handle(PREFIJO + '-correr', async function (event, params) {
    const p = params || {};
    // 📦1259 · La empresa del PEDIDO manda: la vista dice con cual esta
    // trabajando y el main no adivina (ni corre con la de otra empresa).
    const pedida = String(p.empresa || '').trim();
    const empresa = pedida || (await ind.leerEmpresa());
    if (!empresa) {
      return {
        success: false,
        error: {
          code: 'SIN_EMPRESA',
          message: 'No hay empresa con la que trabajar: abre el 1.1 Inducción y Reinducción de una empresa.'
        }
      };
    }
    if (pedida) await ind.guardarEmpresa(pedida);
    return await prog.correr('manual', [empresa]);
  });

  ipcMain.handle(PREFIJO + '-empresa', async function (event, params) {
    const p = params || {};
    const empresa = await ind.guardarEmpresa(p.empresa);
    return { success: true, data: { empresa: empresa } };
  });

  prog.iniciar();
  return ind;
}

module.exports = {
  crearProgramadorInducciones: crearProgramadorInducciones,
  registrarProgramadorInducciones: registrarProgramadorInducciones,
  PREFIJO: PREFIJO,
  ARCHIVO: ARCHIVO
};
