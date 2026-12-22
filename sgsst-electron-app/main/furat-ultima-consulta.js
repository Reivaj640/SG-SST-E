'use strict';
/**
 * main/furat-ultima-consulta.js
 *
 * 📦1256 — La ULTIMA consulta de los accidentes sin radicar (3.2.1), guardada
 * por empresa, CON SU ERROR.
 *
 * QUE PIDE EL OWNER
 * Que el 3.2.1 se parezca al 3.2.3: si la ultima corrida automatica fallo, al
 * abrir el 3.2.1 de esa empresa tiene que verse COMO TERMINO (el aviso real y
 * las fases), no un panel en reposo que olvido lo que paso. Y si cerro bien,
 * tiene que verse el resultado y la fecha legible.
 *
 * DONDE VIVE
 * En un archivo CHICO y propio (`furat-ultima-consulta.json`, al lado del
 * `furat-programacion.json`), con UNA entrada por empresa. NO va en
 * `furat-sin-radicados.json`: ese guarda el resultado BUENO de la consulta
 * (la tabla que el 3.2.1 muestra al abrirse) y no se toca.
 *
 * DOS FUENTES, UNA REGLA (la misma del 3.2.3, 📦1254)
 * · La VISTA (3.2.1) guarda el resultado rico cuando termina de pintar la
 *   tabla: estado, mensaje, fases y tiempos (`validado: true`).
 * · El MAIN guarda un resultado basico cuando una corrida automatica termina
 *   sin la vista abierta (`validado: false`). Si la vista ya guardo el mismo
 *   resultado, el basico NO lo pisa.
 */

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');

const MOD = 'FURAT-ULTIMA-CONSULTA';

const ARCHIVO = 'furat-ultima-consulta.json';
const FASES = ['Sesión', 'Contrato', 'Consulta', 'Resultado'];

function _texto(valor, max) {
  const s = String(valor === undefined || valor === null ? '' : valor);
  return s.length > max ? s.slice(0, max) : s;
}

function _numero(valor) {
  const n = Number(valor);
  return (isFinite(n) && n >= 0) ? Math.floor(n) : 0;
}

/**
 * Una consulta SIEMPRE con la forma correcta. Un archivo viejo, roto o
 * editado a mano no puede romper el visual del 3.2.1.
 * Devuelve null si no hay un resultado terminado/error que mostrar.
 */
function normalizarConsulta(bruto) {
  if (!bruto || typeof bruto !== 'object') return null;
  const estado = bruto.estado === 'error' ? 'error'
    : (bruto.estado === 'terminado' ? 'terminado' : null);
  if (!estado) return null;
  const terminado = estado === 'terminado';
  let fase = Math.floor(Number(bruto.fase) || 0);
  if (fase < 0 || fase > 4) fase = terminado ? 4 : 0;
  if (terminado) fase = 4;
  let pct = Math.floor(Number(bruto.pct) || 0);
  if (pct < 0) pct = 0;
  if (pct > 100) pct = 100;
  if (terminado) pct = 100;
  const mensaje = _texto(
    bruto.mensaje || (terminado ? 'Consulta completada' : 'No se pudo consultar la ARL.'),
    500
  );
  const crudas = Array.isArray(bruto.fases) ? bruto.fases : [];
  const fases = FASES.map(function (nombre, i) {
    const f = (crudas[i] && typeof crudas[i] === 'object') ? crudas[i] : {};
    const estadoFase = (f.estado === 'running' || f.estado === 'done' || f.estado === 'error')
      ? f.estado
      : 'pending';
    const logsCrudos = Array.isArray(f.logs) ? f.logs : [];
    const logs = logsCrudos.slice(-30).map(function (l) {
      const x = (l && typeof l === 'object') ? l : {};
      const nivel = (x.nivel === 'ok' || x.nivel === 'warn' || x.nivel === 'err') ? x.nivel : 'info';
      return {
        hora: _texto(x.hora, 12),
        texto: _texto(x.texto, 300),
        nivel: nivel
      };
    });
    return {
      estado: estadoFase,
      mensaje: _texto(f.mensaje, 300),
      logs: logs
    };
  });
  return {
    estado: estado,
    empresa: _texto(bruto.empresa, 160).trim(),
    fase: fase,
    pct: pct,
    mensaje: mensaje,
    codigo: _texto(bruto.codigo, 60),
    cantidad: _numero(bruto.cantidad),
    inicioTs: _numero(bruto.inicioTs),
    finTs: _numero(bruto.finTs),
    origen: bruto.origen === 'automatico' ? 'automatico' : 'manual',
    fases: fases,
    validado: !!bruto.validado,
    guardadoEn: new Date().toISOString()
  };
}

/**
 * El resultado BASICO que arma el programador del main cuando una corrida
 * termina (la vista puede estar cerrada). La vista, si esta abierta, guarda
 * despues el resultado rico con la tabla ya pintada.
 */
function armarConsultaProgramador(empresa, res) {
  const r = res || {};
  const ok = !!r.ok;
  const finTs = _numero(r.finTs) || Date.now();
  const inicioTs = _numero(r.inicioTs) || finTs;
  const texto = _texto(r.mensaje, 300);
  const mensaje = ok
    ? (texto || 'Consulta completada')
    : (texto || 'No se pudo consultar la ARL.');
  // 📦1256 · El reloj no manda la cantidad aparte: la dice en el mensaje
  // ("2 accidentes sin radicar"). La vista, cuando guarda el resultado rico,
  // manda la cantidad de verdad.
  const mCant = /^(\d+)\s+accidentes?\s+sin\s+radicar/.exec(mensaje);
  const cantidad = mCant ? _numero(mCant[1]) : _numero(r.cantidad);
  const fases = FASES.map(function (nombreFase, i) {
    if (ok) {
      const t = i === 3 ? mensaje : '';
      return {
        estado: 'done',
        mensaje: t,
        logs: t ? [{ hora: '', texto: t, nivel: 'ok' }] : []
      };
    }
    return {
      estado: i === 0 ? 'error' : 'pending',
      mensaje: '',
      logs: i === 0 ? [{ hora: '', texto: mensaje, nivel: 'err' }] : []
    };
  });
  return {
    estado: ok ? 'terminado' : 'error',
    empresa: String(empresa || '').trim(),
    fase: ok ? 4 : 0,
    pct: ok ? 100 : 0,
    mensaje: mensaje,
    codigo: _texto(r.codigo, 60),
    cantidad: cantidad,
    inicioTs: inicioTs,
    finTs: finTs,
    origen: r.motivo === 'manual' ? 'manual' : 'automatico',
    fases: fases,
    validado: false
  };
}

function crearAlmacenUltimaConsulta(opciones) {
  const op = opciones || {};
  const configPath = op.configPath || null;
  const dir = configPath ? path.dirname(configPath) : null;
  const archivo = op.archivo || (dir ? path.join(dir, ARCHIVO) : null);
  const log = op.log || function (msg) { console.log('[' + MOD + '] ' + msg); };

  // 📦1256 · Las escrituras van UNA A LA VEZ (leer-modificar-escribir).
  let _cola = Promise.resolve();
  function _enSerie(fn) {
    const sig = _cola.then(fn, fn);
    _cola = sig.catch(function () { /* la cola no se rompe por un fallo */ });
    return sig;
  }

  async function _leerArchivo() {
    if (!archivo) return null;
    try {
      const crudo = JSON.parse(await fsp.readFile(archivo, 'utf8'));
      if (!crudo || typeof crudo !== 'object') return null;
      if (!crudo.empresas || typeof crudo.empresas !== 'object') crudo.empresas = {};
      return crudo;
    } catch (e) {
      return null;   // todavia no hay archivo: no es un error
    }
  }

  async function _escribirArchivo(crudo) {
    if (!archivo) return false;
    const tmp = archivo + '.tmp';
    try {
      await fsp.writeFile(tmp, JSON.stringify(crudo, null, 2), 'utf8');
      await fsp.rename(tmp, archivo);
      return true;
    } catch (e) {
      log('no se pudo guardar la ultima consulta: ' + e.message);
      try { await fsp.unlink(tmp); } catch (e2) { /* nada que limpiar */ }
      return false;
    }
  }

  function _clave(empresa) {
    return String(empresa === undefined || empresa === null ? '' : empresa).trim();
  }

  /** La ultima consulta guardada de una empresa (null si nunca se guardo). */
  async function leer(empresa) {
    const clave = _clave(empresa);
    if (!clave) return null;
    const crudo = await _leerArchivo();
    if (!crudo || !crudo.empresas) return null;
    return normalizarConsulta(crudo.empresas[clave]);
  }

  /** Guarda el resultado de una empresa. */
  async function guardar(empresa, consulta) {
    const clave = _clave(empresa);
    if (!clave) return false;
    const nueva = normalizarConsulta(Object.assign({}, consulta || {}, { empresa: clave }));
    if (!nueva) return false;
    return await _enSerie(async function () {
      const crudo = (await _leerArchivo()) || {};
      crudo.empresas = (crudo.empresas && typeof crudo.empresas === 'object') ? crudo.empresas : {};
      const actual = crudo.empresas[clave];
      // 📦1256 · El resultado BASICO del main no pisa el RICO que ya guardo la
      // vista para la MISMA corrida (el rico trae las fases y la tabla).
      if (actual && actual.validado && !nueva.validado &&
          Number(actual.inicioTs || 0) >= Number(nueva.inicioTs || 0)) {
        return true;
      }
      crudo.empresas[clave] = nueva;
      return await _escribirArchivo(crudo);
    });
  }

  /** Guarda el resultado basico de una empresa que devolvio el programador. */
  async function guardarResultadoEmpresa(empresa, res) {
    return await guardar(empresa, armarConsultaProgramador(empresa, res));
  }

  return {
    archivo: archivo,
    leer: leer,
    guardar: guardar,
    guardarResultadoEmpresa: guardarResultadoEmpresa
  };
}

/**
 * Registra los canales IPC del 3.2.1 para la ultima consulta por empresa:
 * · `furat:ultima-consulta-leer`    -> la ultima guardada de una empresa.
 * · `furat:ultima-consulta-guardar` -> guarda el resultado que pinta la vista.
 */
function registrarUltimaConsultaFurat(app, opciones) {
  const electron = require('electron');
  const ipcMain = electron.ipcMain;
  const almacen = crearAlmacenUltimaConsulta(opciones || {});

  ipcMain.handle('furat:ultima-consulta-leer', async function (event, params) {
    const p = params || {};
    const empresa = String(p.empresa || '');
    const ultima = await almacen.leer(empresa);
    return {
      success: true,
      data: { empresa: empresa, ultima: ultima || null }
    };
  });

  ipcMain.handle('furat:ultima-consulta-guardar', async function (event, params) {
    const p = params || {};
    const empresa = String(p.empresa || '');
    const ok = await almacen.guardar(empresa, p.consulta);
    const ultima = await almacen.leer(empresa);
    return {
      success: !!ok,
      data: { empresa: empresa, ultima: ultima || null }
    };
  });

  return almacen;
}

module.exports = {
  crearAlmacenUltimaConsulta: crearAlmacenUltimaConsulta,
  registrarUltimaConsultaFurat: registrarUltimaConsultaFurat,
  normalizarConsulta: normalizarConsulta,
  armarConsultaProgramador: armarConsultaProgramador,
  ARCHIVO: ARCHIVO,
  FASES: FASES
};
