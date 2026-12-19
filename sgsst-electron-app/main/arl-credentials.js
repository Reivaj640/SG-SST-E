// =====================================================================
// 📦1229 — Credenciales de la ARL Colmena, cifradas.
//
// 🔐 Por qué un archivo aparte: el usuario y la clave de la ARL abren el
// reporte de accidentes de la empresa (datos de sus trabajadores). Guardarlos
// en la base o en localStorage los dejaría en texto plano para cualquier
// programa con acceso de lectura al perfil de Chromium (un antivirus, un
// backup, el sincronizador de Drive). Es el MISMO motivo y el MISMO mecanismo
// que `main/auth-credentials.js`: safeStorage (DPAPI en Windows), archivo
// `arl-credentials.enc` al lado del config, nunca en la base, nunca en logs.
//
// La API es calcada de auth-credentials.js a propósito: no es un invento nuevo,
// es el del proyecto. Lo que cambia son los campos (usuario/clave en vez de
// email/password) porque la ARL no pide correo sino "Nombre de usuario".
// =====================================================================

const fs = require('fs');
const path = require('path');

const ENC_FILENAME = 'arl-credentials.enc';
const ENC_VERSION = 1;

/**
 * safeStorage se pide DENTRO de la función, no al cargar el módulo, por la misma
 * razón que en auth-credentials.js: este módulo también se carga desde tests
 * que mockean electron, y un require de electron en el tope lo rompería.
 */
function _safeStorage() {
  try {
    // eslint-disable-next-line global-require
    const electron = require('electron');
    const ss = electron.safeStorage || (electron.app && electron.app.safeStorage);
    if (ss && typeof ss.isEncryptionAvailable === 'function') return ss;
  } catch (e) {
    // Sin Electron (node pelado en tests).
  }
  return null;
}

function _encryptionAvailable() {
  const ss = _safeStorage();
  if (!ss) return false;
  try {
    return ss.isEncryptionAvailable();
  } catch (e) {
    return false;
  }
}

/** Ruta del archivo cifrado, derivada del configPath para no cambiar la API. */
function _encPath(configPath) {
  if (!configPath) return null;
  return path.join(path.dirname(configPath), ENC_FILENAME);
}

/**
 * Lee y descifra. Devuelve null si no existe, si safeStorage no está
 * disponible, o si el archivo está corrupto.
 *
 * Si el descifrado falla (cambio de usuario de Windows, de keyring en Linux o
 * archivo alterado) el archivo se BORRA y se devuelve null: no hay forma de
 * recuperar una contraseña cifrada con una clave que ya no tenemos. Es la misma
 * política que siguen google-tokens y firma-bridge.
 */
function loadCredentials(configPath) {
  const p = _encPath(configPath);
  if (!p) return null;
  if (!fs.existsSync(p)) return null;
  const ss = _safeStorage();
  if (!ss || !_encryptionAvailable()) {
    console.warn('[ArlCredentials] safeStorage no disponible; no se puede leer ' + ENC_FILENAME);
    return null;
  }
  try {
    const buf = fs.readFileSync(p);
    const json = ss.decryptString(buf);
    const raw = JSON.parse(json);
    if (!raw || raw.version !== ENC_VERSION || !raw.usuario) {
      throw new Error('formato inesperado');
    }
    return { usuario: raw.usuario, clave: raw.clave || '' };
  } catch (e) {
    console.warn('[ArlCredentials] No se pudo descifrar ' + ENC_FILENAME + ' (' + e.message +
      '). Se borra; el usuario tendrá que escribir su clave otra vez.');
    try { fs.unlinkSync(p); } catch (e2) { /* si tampoco se puede borrar, da igual */ }
    return null;
  }
}

function _writeEncrypted(configPath, data) {
  const p = _encPath(configPath);
  if (!p) return false;
  const ss = _safeStorage();
  if (!ss || !_encryptionAvailable()) return false;
  try {
    const env = ss.encryptString(JSON.stringify({
      version: ENC_VERSION,
      usuario: data.usuario,
      clave: data.clave || ''
    }));
    fs.writeFileSync(p, env);
    return true;
  } catch (e) {
    console.error('[ArlCredentials] No se pudo escribir ' + ENC_FILENAME + ': ' + e.message);
    return false;
  }
}

/**
 * Guarda las credenciales CIFRADAS.
 *
 * Si safeStorage no está disponible, NO se guardan: se evita dejar una segunda
 * copia en texto plano que el usuario no sabe que tiene. Lo que se pierde es
 * que la ARL se recuerde entre arranques — que es justamente lo que el owner
 * pidió ("un modal que solicite los datos de usuario y clave").
 */
function saveCredentials(configPath, data) {
  if (!configPath || !data || !data.usuario) return false;
  if (!_encryptionAvailable()) {
    console.warn('[ArlCredentials] safeStorage no disponible; NO se guardan las ' +
      'credenciales (no se pueden cifrar).');
    return false;
  }
  return _writeEncrypted(configPath, { usuario: data.usuario, clave: data.clave || '' });
}

/** Borra las credenciales guardadas. Usado cuando el owner desmarca "Recordar". */
function clearCredentials(configPath) {
  const p = _encPath(configPath);
  if (!p) return false;
  try {
    if (fs.existsSync(p)) fs.unlinkSync(p);
    return true;
  } catch (e) {
    console.error('[ArlCredentials] No se pudo borrar ' + ENC_FILENAME + ': ' + e.message);
    return false;
  }
}

/** ¿Hay credenciales guardadas? No descifra: solo mira si el archivo existe. */
function hasCredentials(configPath) {
  const p = _encPath(configPath);
  return !!(p && fs.existsSync(p));
}

module.exports = {
  saveCredentials,
  loadCredentials,
  clearCredentials,
  hasCredentials,
  ENC_FILENAME
};
