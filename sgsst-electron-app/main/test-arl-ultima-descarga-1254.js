/* 📦1254 — La ÚLTIMA descarga/automatización del 3.2.3 se mantiene visible
 * y sobrevive a reinicios o nuevos inicios de la app.
 *
 * Qué verifica:
 *   A. ALMACÉN MAIN (`main/arl-ultima-descarga.js`): normaliza, guarda por
 *      empresa, sobrevive a una instancia nueva, tolera archivo roto, el
 *      resultado básico del main no pisa el rico de la vista para la misma
 *      corrida, registra sus canales IPC y el programador guarda el
 *      resultado de cada empresa (también con la vista cerrada).
 *   B. MÓDULO 3.2.3 (jsdom): al terminar bien o mal guarda el visual rico
 *      (4 fases, mensaje, avisos, tiempos); ya NO se oculta solo a los
 *      6/10 segundos; al reiniciar se restaura el resultado de la empresa
 *      (también el básico de una corrida automática); una corrida en vivo
 *      no se pisa con lo guardado; cada empresa ve lo suyo.
 *   C. CABLEADO: main -> preload -> index -> módulo y cache-bust.
 *   D. MORDIDAS: mutar el código real tiene que romper los checks.
 *
 * Uso: node main/test-arl-ultima-descarga-1254.js
 */

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const F_ALMACEN = path.join(ROOT, 'main', 'arl-ultima-descarga.js');
const F_PROG = path.join(ROOT, 'main', 'arl-programador.js');
const F_MAIN = path.join(ROOT, 'main.js');
const F_PRELOAD = path.join(ROOT, 'preload.js');
const F_RENDERER = path.join(ROOT, 'renderer.js');
const DIR_MOD = path.join(ROOT, 'modules', 'gestion-salud', 'registro-estadistico');
const F_MODULO = path.join(DIR_MOD, 'registro-estadistico.js');
const F_HTML = path.join(DIR_MOD, 'registro-estadistico.html');
const F_INDEX = path.join(DIR_MOD, 'index.js');

const checks = [];
function chk(name, cond, extra) {
  const ok = (typeof cond === 'function') ? !!cond() : !!cond;
  checks.push({ name: name, ok: ok, extra: extra || '' });
}
function correr() {
  let failed = 0;
  checks.forEach(function (c) {
    if (!c.ok) failed++;
    console.log((c.ok ? 'OK  ' : 'FAIL') + '  ' + c.name + (c.extra ? '  [' + c.extra + ']' : ''));
  });
  console.log('---');
  console.log((checks.length - failed) + '/' + checks.length + ' OK');
  process.exit(failed === 0 ? 0 : 1);
}
function leer(p) {
  try { return fs.readFileSync(p, 'utf8'); } catch (e) { return ''; }
}
function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }
async function ticks(n) { for (let i = 0; i < n; i++) await tick(); }
function copia(x) { return JSON.parse(JSON.stringify(x)); }

const almacenSrc = leer(F_ALMACEN);
const progSrc = leer(F_PROG);
const mainJs = leer(F_MAIN);
const preload = leer(F_PRELOAD);
const renderer = leer(F_RENDERER);
const modulo = leer(F_MODULO);
const html = leer(F_HTML);
const indexMod = leer(F_INDEX);

const tmpDir = path.join(os.tmpdir(), 'ka-1254-ultima-descarga');
try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (e) { /* no existia */ }
fs.mkdirSync(tmpDir, { recursive: true });

// Carga el almacén desde fuente (permite mutarlo para las mordidas sin tocar
// el módulo real). `requireExtra` interviene para el mock de `electron`.
function cargarAlmacen(src, requireExtra) {
  const mod = { exports: {} };
  const req = function (id) {
    if (typeof requireExtra === 'function') {
      const r = requireExtra(id);
      if (r) return r;
    }
    return require(id);
  };
  const fn = new Function('module', 'exports', 'require', '__filename', '__dirname', src);
  fn(mod, mod.exports, req, F_ALMACEN, path.dirname(F_ALMACEN));
  return mod.exports;
}

const A = cargarAlmacen(almacenSrc);

// ══════════════════ A. EL ALMACÉN MAIN ════════════════════════════════════

function snapshotOk(extra) {
  return Object.assign({
    estado: 'terminado',
    empresa: 'Tempoactiva',
    fase: 4,
    pct: 100,
    mensaje: 'Tabla actualizada (1 registro)',
    inicioTs: 1000,
    finTs: 1500,
    origen: 'manual',
    fases: [
      { estado: 'done', mensaje: 'Sesión lista', logs: [{ hora: '10:00:01', texto: 'Sesión de la ARL lista', nivel: 'ok' }] },
      { estado: 'done', mensaje: 'Contrato elegido', logs: [{ hora: '10:00:02', texto: 'Contrato elegido', nivel: 'ok' }] },
      { estado: 'done', mensaje: 'Excel descargado', logs: [{ hora: '10:00:03', texto: 'Excel descargado: Descargado.xls', nivel: 'ok' }] },
      { estado: 'done', mensaje: 'Tabla actualizada (1 registro)', logs: [{ hora: '10:00:04', texto: 'Tabla actualizada (1 registro)', nivel: 'ok' }] }
    ],
    validado: true
  }, extra || {});
}

function snapshotError(extra) {
  return Object.assign({
    estado: 'error',
    empresa: 'Tempoactiva',
    fase: 2,
    pct: 32,
    mensaje: 'No se pudo elegir el contrato de Tempoactiva en el portal.',
    inicioTs: 2000,
    finTs: 2400,
    origen: 'manual',
    fases: [
      { estado: 'done', mensaje: 'Sesión lista', logs: [] },
      { estado: 'error', mensaje: 'No se pudo elegir el contrato', logs: [{ hora: '10:01:00', texto: 'No se pudo elegir el contrato de Tempoactiva en el portal.', nivel: 'err' }] },
      { estado: 'pending', mensaje: '', logs: [] },
      { estado: 'pending', mensaje: '', logs: [] }
    ],
    validado: true
  }, extra || {});
}

chk('A1 normalizarDescarga limpia valores y rechaza lo que no es un resultado', function () {
  const nulo = A.normalizarDescarga(null) === null && A.normalizarDescarga({ estado: 'corriendo' }) === null;
  const n = A.normalizarDescarga({
    estado: 'terminado', empresa: '  Tempoactiva ', fase: 2, pct: 250,
    mensaje: 'Listo', fases: 'no', origen: 'otro', extra: 'se cae'
  });
  const e = A.normalizarDescarga({
    estado: 'error', empresa: 'Tempoactiva', fase: 99, pct: -5,
    mensaje: '', fases: [{ estado: 'raro', logs: [{ nivel: 'raro', texto: 'x' }] }]
  });
  return nulo && !!n && n.empresa === 'Tempoactiva' && n.fase === 4 && n.pct === 100 &&
    n.origen === 'manual' && n.fases.length === 4 && !('extra' in n) &&
    !!e && e.fase === 0 && e.pct === 0 && e.fases[0].estado === 'pending' &&
    e.fases[0].logs[0].nivel === 'info' && e.mensaje.length > 0;
});

(async function () {
  const archivo = path.join(tmpDir, 'almacen-a.json');
  const a1 = A.crearAlmacenUltimaDescarga({ archivo: archivo, log: function () {} });
  const antes = await a1.leer('Tempoactiva');
  const okA = await a1.guardar('Tempoactiva', snapshotOk());
  const okB = await a1.guardar('Temposum', snapshotError({
    empresa: 'Temposum', mensaje: 'No se pudo elegir el contrato de Temposum en el portal.'
  }));
  const okVacio = await a1.guardar('', snapshotOk());
  const okInvalido = await a1.guardar('Tempoactiva', { estado: 'corriendo' });

  // "Reinicio" del main: una instancia NUEVA lee el mismo archivo.
  const a2 = A.crearAlmacenUltimaDescarga({ archivo: archivo, log: function () {} });
  const leidaA = await a2.leer('Tempoactiva');
  const leidaB = await a2.leer('Temposum');
  const leidaNadie = await a2.leer('Cootracom');
  const crudo = JSON.parse(fs.readFileSync(archivo, 'utf8'));

  chk('A2 guarda por empresa y una instancia nueva (reinicio) lee lo mismo',
    antes === null && okA === true && okB === true && okVacio === false && okInvalido === false &&
    !!leidaA && leidaA.estado === 'terminado' && leidaA.empresa === 'Tempoactiva' &&
    leidaA.mensaje === 'Tabla actualizada (1 registro)' &&
    leidaA.fases.length === 4 && leidaA.fases[1].logs[0].texto === 'Contrato elegido' &&
    !!leidaB && leidaB.estado === 'error' && leidaB.empresa === 'Temposum' &&
    leidaB.mensaje.indexOf('Temposum') >= 0 && leidaNadie === null &&
    Object.keys(crudo.empresas).sort().join(',') === 'Tempoactiva,Temposum',
    JSON.stringify({ a: leidaA && leidaA.mensaje, b: leidaB && leidaB.mensaje }));

  // Archivo roto: no explota; el siguiente guardado lo repara.
  const archivoRoto = path.join(tmpDir, 'almacen-roto.json');
  fs.writeFileSync(archivoRoto, '{ esto no es json', 'utf8');
  const aRoto = A.crearAlmacenUltimaDescarga({ archivo: archivoRoto, log: function () {} });
  const rotoLeido = await aRoto.leer('Tempoactiva');
  const rotoGuardado = await aRoto.guardar('Tempoactiva', snapshotOk());
  const rotoDespues = await aRoto.leer('Tempoactiva');
  const tmpSobrante = fs.existsSync(archivoRoto + '.tmp');

  chk('A3 un archivo roto no rompe la lectura y se repara al guardar (sin .tmp colgado)',
    rotoLeido === null && rotoGuardado === true && !!rotoDespues &&
    rotoDespues.mensaje === 'Tabla actualizada (1 registro)' && tmpSobrante === false);

  // Carrera vista vs main: el básico del main no pisa el rico de la vista de
  // la MISMA corrida; una corrida nueva sí reemplaza al anterior.
  const archivoCarrera = path.join(tmpDir, 'almacen-carrera.json');
  const ac = A.crearAlmacenUltimaDescarga({ archivo: archivoCarrera, log: function () {} });
  await ac.guardar('Tempoactiva', snapshotOk({ inicioTs: 1000, finTs: 1500 }));
  // El main arrancó un instante antes que la vista (inicioTs 990) y termina
  // después; la vista ya validó y guardó el resultado rico.
  await ac.guardarResultadoEmpresa('Tempoactiva', {
    ok: true, mensaje: 'Descargado.xls', inicioTs: 990, finTs: 2000, motivo: 'programada'
  });
  const trasBasico = await ac.leer('Tempoactiva');
  // Corrida automática NUEVA del día siguiente: ya no es la misma corrida.
  await ac.guardarResultadoEmpresa('Tempoactiva', {
    ok: true, mensaje: 'Nuevo.xls', inicioTs: 5000, finTs: 6000, motivo: 'programada'
  });
  const trasNueva = await ac.leer('Tempoactiva');
  // La vista de la nueva corrida valida y guarda el resultado rico.
  await ac.guardar('Tempoactiva', snapshotOk({
    inicioTs: 5010, finTs: 6500, mensaje: 'Tabla actualizada (3 registros)'
  }));
  const trasRicoNuevo = await ac.leer('Tempoactiva');

  chk('A4 el básico del main no pisa el rico de la vista de la misma corrida; la corrida nueva sí actualiza',
    !!trasBasico && trasBasico.mensaje === 'Tabla actualizada (1 registro)' && trasBasico.validado === true &&
    !!trasNueva && trasNueva.mensaje === 'Excel descargado: Nuevo.xls' &&
    trasNueva.origen === 'automatico' && trasNueva.validado === false &&
    !!trasRicoNuevo && trasRicoNuevo.mensaje === 'Tabla actualizada (3 registros)' &&
    trasRicoNuevo.validado === true,
    JSON.stringify({ trasBasico: trasBasico && trasBasico.mensaje, trasNueva: trasNueva && trasNueva.mensaje }));

  // El resultado básico que arma el programador (vista cerrada).
  const basicoOk = A.armarDescargaProgramador('Tempoactiva', {
    ok: true, mensaje: 'Reporte.xls', motivo: 'programada', inicioTs: 100, finTs: 200
  });
  const basicoErr = A.armarDescargaProgramador('Tempoactiva', {
    ok: false, mensaje: 'conectate con la ARL', motivo: 'manual', inicioTs: 100, finTs: 200
  });
  chk('A5 armarDescargaProgramador arma el resultado básico (ok y error) sin inventar fases',
    basicoOk.estado === 'terminado' && basicoOk.fase === 4 && basicoOk.pct === 100 &&
    basicoOk.origen === 'automatico' && basicoOk.validado === false &&
    basicoOk.mensaje === 'Excel descargado: Reporte.xls' &&
    basicoOk.fases.every(function (f) { return f.estado === 'done'; }) &&
    basicoErr.estado === 'error' && basicoErr.fase === 0 && basicoErr.pct === 0 &&
    basicoErr.origen === 'manual' && basicoErr.mensaje === 'conectate con la ARL' &&
    basicoErr.fases[0].estado === 'error' && basicoErr.fases[0].logs[0].nivel === 'err');

  // Canales IPC del almacén (con electron mockeado).
  const handlers = {};
  const electronFalso = { ipcMain: { handle: function (canal, fn) { handlers[canal] = fn; } } };
  const Aipc = cargarAlmacen(almacenSrc, function (id) {
    return id === 'electron' ? electronFalso : null;
  });
  const archivoIpc = path.join(tmpDir, 'almacen-ipc.json');
  const aIpc = Aipc.registrarUltimaDescargaArl(null, { archivo: archivoIpc, log: function () {} });
  const hLeer = handlers['arl:ultima-descarga-leer'];
  const hGuardar = handlers['arl:ultima-descarga-guardar'];
  const leerVacio = await hLeer(null, { empresa: 'Tempoactiva' });
  const guardadoIpc = await hGuardar(null, {
    empresa: 'Tempoactiva', descarga: snapshotOk({ inicioTs: 7000, finTs: 7100 })
  });
  const leidoIpc = await hLeer(null, { empresa: 'Tempoactiva' });
  chk('A6 registra los canales arl:ultima-descarga-leer/guardar y devuelve la última por empresa',
    typeof hLeer === 'function' && typeof hGuardar === 'function' &&
    !!aIpc && leerVacio.success === true && leerVacio.data.ultima === null &&
    guardadoIpc.success === true && guardadoIpc.data.ultima.mensaje === 'Tabla actualizada (1 registro)' &&
    leidoIpc.success === true && leidoIpc.data.ultima.validado === true);

  // El programador guarda el resultado de CADA empresa cuando la vista está
  // cerrada: una corrida automática real (con fakes) deja el archivo listo.
  const PROG = requiereProg();
  const archivoProg = path.join(tmpDir, 'prog-1254.json');
  const almacenProg = A.crearAlmacenUltimaDescarga({
    archivo: path.join(tmpDir, 'almacen-prog.json'), log: function () {}
  });
  const hookLlamadas = [];
  const prog = PROG.crearProgramador({
    archivo: archivoProg,
    leerEmpresas: async function () { return ['Aseplus', 'Tempoactiva', 'Cootracom']; },
    resolverCarpetaArl: async function (empresa) {
      return empresa === 'Cootracom' ? null : 'C:\\prueba\\' + empresa + '\\3.2.3\\ARL Colmena';
    },
    preparar: function () {},
    exportar: async function (params) {
      if (params.empresa === 'Tempoactiva') {
        return { success: false, error: { code: 'SIN_CONTRATO', message: 'ningun contrato coincide' } };
      }
      return { success: true, data: { nombre: 'Reporte.xls', ruta: 'C:\\prueba\\Reporte.xls' } };
    },
    guardarResultadoEmpresa: async function (empresa, res) {
      hookLlamadas.push({ empresa: empresa, res: copia(res) });
      return await almacenProg.guardarResultadoEmpresa(empresa, res);
    },
    notificar: function () {},
    cerrarPortal: function () {},
    ahora: function () { return new Date(2026, 11, 21, 9, 0, 0); },
    log: function () {}
  });
  const corrida = await prog.correr('programada');
  const guardadoAseplus = await almacenProg.leer('Aseplus');
  const guardadoTempo = await almacenProg.leer('Tempoactiva');
  const guardadoCootra = await almacenProg.leer('Cootracom');

  chk('A7 el programador guarda el resultado de cada empresa (vista cerrada) y salta la que no tiene carpeta',
    corrida && corrida.success === true &&
    hookLlamadas.length === 2 &&
    hookLlamadas.every(function (h) {
      return h.res.inicioTs > 0 && h.res.finTs >= h.res.inicioTs && h.res.motivo === 'programada';
    }) &&
    !!guardadoAseplus && guardadoAseplus.estado === 'terminado' &&
    guardadoAseplus.mensaje === 'Excel descargado: Reporte.xls' &&
    guardadoAseplus.origen === 'automatico' &&
    !!guardadoTempo && guardadoTempo.estado === 'error' &&
    guardadoTempo.mensaje === 'ningun contrato coincide' &&
    guardadoCootra === null,
    JSON.stringify({ llamadas: hookLlamadas.map(function (h) { return h.empresa; }),
      aseplus: guardadoAseplus && guardadoAseplus.mensaje, tempo: guardadoTempo && guardadoTempo.estado }));

  // ── B · Módulo real en jsdom ─────────────────────────────────────────────

  const FILA_DOWNLOAD = [
    2022, '2022-05-12', 'mayo', 'Cartagena', 'At', 'Persona Descargada', 'CC 5', 'Cargo',
    'Propios del trabajo', 'Muy leve', 'Cerrado', 'NO', 'Brazos', 'Golpe',
    'Bodega', 'Caja', 'Contusion', 'Descripcion descargada', '1'
  ];
  const RUTA_DOWNLOAD = 'C:\\datos\\Tempoactiva\\3.2.3\\ARL Colmena\\Descargado.xls';
  const PROXIMA_ISO = new Date(2026, 11, 25, 9, 0, 0).toISOString();

  function crearAlmacenFake(inicial) {
    const datos = copia(inicial || {});
    const llamadas = { leidas: [], guardadas: [] };
    return {
      datos: datos,
      llamadas: llamadas,
      leer: function (params) {
        const empresa = String((params && params.empresa) || '');
        llamadas.leidas.push(empresa);
        const u = datos[empresa] ? copia(datos[empresa]) : null;
        return Promise.resolve({ success: true, data: { empresa: empresa, ultima: u } });
      },
      guardar: function (params) {
        const empresa = String((params && params.empresa) || '');
        const descarga = (params && params.descarga) ? copia(params.descarga) : null;
        llamadas.guardadas.push({ empresa: empresa, descarga: descarga });
        if (descarga) datos[empresa] = copia(descarga);
        return Promise.resolve({ success: !!descarga, data: { empresa: empresa, ultima: descarga } });
      }
    };
  }

  function montarModulo(codigo, opciones) {
    const { JSDOM } = require('jsdom');
    opciones = opciones || {};
    const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'http://localhost/' });
    const w = dom.window;
    const empresa = opciones.empresa || 'Tempoactiva';
    const almacen = opciones.almacen || crearAlmacenFake();
    const delays = [];
    const origSetTimeout = w.setTimeout.bind(w);
    w.setTimeout = function (fn, ms) {
      delays.push(Number(ms) || 0);
      return origSetTimeout(fn, ms);
    };
    const llamadas = {
      cargar: [], exportar: 0, carpeta: 0, preparadas: [],
      guardadasAuto: [], corridas: 0,
      estadoCb: null, progresoCb: null, programacionCb: null
    };
    w.currentCompany = empresa;
    const programacion = opciones.programacion || {
      activa: true, dias: [1, 5], hora: '09:00', mostrarVentana: false,
      empresas: [empresa], ultimaCorrida: null, proxima: PROXIMA_ISO
    };
    const porRuta = opciones.porRuta || {};
    const datosIniciales = opciones.datosIniciales || [FILA_DOWNLOAD];
    const leerUltima = opciones.leerUltima || function (params) { return almacen.leer(params); };
    w.electronAPI = {
      registroEstadisticoCargarDatos: function (companyName, ruta) {
        llamadas.cargar.push([companyName, ruta]);
        const datos = (ruta && porRuta[ruta]) ? porRuta[ruta] : datosIniciales;
        return Promise.resolve({
          success: true, data: datos, isEmpty: datos.length === 0,
          file: ruta ? String(ruta).split(/[\\/]/).pop() : 'inicial.xls',
          ruta: ruta || 'C:\\datos\\inicial.xls'
        });
      },
      registroEstadisticoCarpeta: function () {
        llamadas.carpeta++;
        return Promise.resolve({
          success: true,
          data: {
            ruta: 'C:\\datos\\' + empresa + '\\3.2.3',
            subcarpetaArl: 'C:\\datos\\' + empresa + '\\3.2.3\\ARL Colmena'
          }
        });
      },
      arlEstado: function () { return Promise.resolve({ success: true, data: { estado: 'cerrado' } }); },
      arlCredencialesEstado: function () {
        return Promise.resolve({ success: true, data: { guardadas: false } });
      },
      arlConectar: function () {
        return Promise.resolve({ success: true, data: { estado: 'conectado', mensaje: 'ok' } });
      },
      arlPrepararDescarga: function (payload) {
        llamadas.preparadas.push(payload);
        return Promise.resolve({ success: true, data: { preparado: true } });
      },
      arlExportar: function () {
        llamadas.exportar++;
        return Promise.resolve({
          success: true,
          data: {
            nombre: 'Export.xls', ruta: 'C:\\datos\\Export.xls',
            carpeta: 'C:\\datos\\3.2.3\\ARL Colmena'
          }
        });
      },
      arlProgramacionEstado: function () {
        return Promise.resolve({ success: true, data: programacion });
      },
      arlProgramacionGuardar: function (cfg) {
        llamadas.guardadasAuto.push(cfg);
        const base = Object.assign({}, programacion, cfg);
        base.proxima = base.activa ? PROXIMA_ISO : null;
        return Promise.resolve({ success: true, data: base });
      },
      arlProgramacionCorrer: function () {
        llamadas.corridas++;
        return Promise.resolve({ success: true, data: { ok: 1, empresas: 1 } });
      },
      arlUltimaDescargaLeer: function (params) { return leerUltima(params); },
      arlUltimaDescargaGuardar: function (params) { return almacen.guardar(params); },
      onArlEstadoCambio: function (cb) { llamadas.estadoCb = cb; return function () {}; },
      onArlProgreso: function (cb) { llamadas.progresoCb = cb; return function () {}; },
      onArlProgramacion: function (cb) { llamadas.programacionCb = cb; return function () {}; },
      openPath: function () { return Promise.resolve(); },
      isMaximized: function () { return Promise.resolve(false); }
    };
    w.eval(codigo);
    return {
      dom: dom, w: w, d: w.document, llamadas: llamadas,
      almacen: almacen, delays: delays
    };
  }

  function textoEl(d, id) {
    const el = d.getElementById(id);
    return el ? String(el.textContent || '').replace(/\s+/g, ' ').trim() : '';
  }

  function snapshotUI(m) {
    const d = m.d;
    const wrap = d.getElementById('kAutoWrap');
    const detalle = d.getElementById('kAutoDetalle');
    return {
      esProgreso: !!(wrap && wrap.classList.contains('is-progreso')),
      esTerminado: !!(wrap && wrap.classList.contains('is-terminado')),
      esError: !!(wrap && wrap.classList.contains('is-error')),
      esAjena: !!(wrap && wrap.classList.contains('is-ajena')),
      fase: textoEl(d, 'kAutoProgFase'),
      pct: textoEl(d, 'kAutoProgPct'),
      msg: textoEl(d, 'kAutoProgMsg'),
      detalleAbierto: !!(detalle && detalle.classList.contains('is-open')),
      detalleTitulo: textoEl(d, 'kAutoDetalleTitulo'),
      detalleEmpresa: textoEl(d, 'kAutoDetalleEmpresa'),
      detalleFases: Array.prototype.slice.call(d.querySelectorAll('#kAutoDetalleFases > li')).map(function (li) {
        return {
          clase: li.className,
          logs: Array.prototype.slice.call(li.querySelectorAll('.kair-s323-auto-detalle-logs li')).map(function (x) {
            return x.textContent || '';
          })
        };
      }),
      nodos: Array.prototype.slice.call(d.querySelectorAll('.kair-s323-auto-prog-nodo')).map(function (n) {
        return n.className;
      }),
      tabla: textoEl(d, 'kTableBody')
    };
  }

  function emitirProgreso(m, payload) {
    if (m.llamadas.progresoCb) m.llamadas.progresoCb(payload);
  }

  async function escenarioDescargaYReinicio(codigo) {
    const almacen = crearAlmacenFake();
    const m1 = montarModulo(codigo || modulo, {
      almacen: almacen,
      porRuta: (function () { const o = {}; o[RUTA_DOWNLOAD] = [FILA_DOWNLOAD]; return o; })()
    });
    await ticks(8);
    const inicial = snapshotUI(m1);
    emitirProgreso(m1, { tipo: 'inicio', empresa: 'Tempoactiva', origen: 'automatico', corrida: 1 });
    emitirProgreso(m1, { tipo: 'fase', empresa: 'Tempoactiva', corrida: 1, fase: 1, estado: 'running', pct: 4, mensaje: 'Abriendo el portal de la ARL Colmena…', nivel: 'info' });
    emitirProgreso(m1, { tipo: 'fase', empresa: 'Tempoactiva', corrida: 1, fase: 1, estado: 'done', pct: 25, mensaje: 'Sesión de la ARL lista', nivel: 'ok' });
    emitirProgreso(m1, { tipo: 'fase', empresa: 'Tempoactiva', corrida: 1, fase: 2, estado: 'running', pct: 46, mensaje: 'Contrato de Tempoactiva elegido (Nit 900123)', nivel: 'ok' });
    emitirProgreso(m1, { tipo: 'fase', empresa: 'Tempoactiva', corrida: 1, fase: 3, estado: 'running', pct: 82, mensaje: 'Generando el Excel del reporte…', nivel: 'info' });
    emitirProgreso(m1, { tipo: 'fase', empresa: 'Tempoactiva', corrida: 1, fase: 3, estado: 'done', pct: 96, mensaje: 'Excel descargado: Descargado.xls', nivel: 'ok' });
    emitirProgreso(m1, { tipo: 'fase', empresa: 'Tempoactiva', corrida: 1, fase: 4, estado: 'running', pct: 98, mensaje: 'Revisando el archivo y actualizando la tabla…', nivel: 'info' });
    emitirProgreso(m1, { tipo: 'fin', empresa: 'Tempoactiva', corrida: 1, ok: true, error: '' });
    const ev = m1.llamadas.estadoCb;
    if (ev) ev({ estado: 'conectado', descarga: { nombre: 'Descargado.xls', ruta: RUTA_DOWNLOAD, empresa: 'Tempoactiva' } });
    await ticks(14);
    const trasValidacion = snapshotUI(m1);
    const ultimaGuardada = almacen.llamadas.guardadas.length
      ? almacen.llamadas.guardadas[almacen.llamadas.guardadas.length - 1]
      : null;

    // "Reinicio de la app": una instancia NUEVA del módulo, mismo almacén.
    const m2 = montarModulo(codigo || modulo, { almacen: almacen });
    await ticks(12);
    const trasReinicio = snapshotUI(m2);
    m2.d.getElementById('kAutoBtn').click();
    const detalleTrasReinicio = snapshotUI(m2);
    return {
      inicial: inicial, trasValidacion: trasValidacion,
      ultimaGuardada: ultimaGuardada,
      almacen: almacen,
      m1Delays: m1.delays.slice(), m2Delays: m2.delays.slice(),
      trasReinicio: trasReinicio, detalleTrasReinicio: detalleTrasReinicio
    };
  }

  const desc = await escenarioDescargaYReinicio();

  chk('B1 una descarga terminada guarda el visual rico (4 fases, mensaje y avisos) de la empresa',
    !!desc.ultimaGuardada && desc.ultimaGuardada.empresa === 'Tempoactiva' &&
    desc.ultimaGuardada.descarga.estado === 'terminado' &&
    desc.ultimaGuardada.descarga.mensaje === 'Tabla actualizada (1 registro)' &&
    desc.ultimaGuardada.descarga.origen === 'automatico' &&
    desc.ultimaGuardada.descarga.validado === true &&
    desc.ultimaGuardada.descarga.fases.length === 4 &&
    desc.ultimaGuardada.descarga.fases.every(function (f) { return f.estado === 'done'; }) &&
    desc.ultimaGuardada.descarga.fases[1].logs.some(function (l) {
      return l.texto.indexOf('Contrato de Tempoactiva elegido') >= 0;
    }) &&
    desc.ultimaGuardada.descarga.inicioTs > 0 &&
    desc.ultimaGuardada.descarga.finTs >= desc.ultimaGuardada.descarga.inicioTs,
    JSON.stringify(desc.ultimaGuardada && desc.ultimaGuardada.descarga && {
      estado: desc.ultimaGuardada.descarga.estado,
      mensaje: desc.ultimaGuardada.descarga.mensaje,
      fases: desc.ultimaGuardada.descarga.fases.length
    }));

  chk('B2 el resultado NO se oculta solo: no hay temporizador de 6s/10s y sigue visible',
    desc.trasValidacion.esTerminado === true && desc.trasValidacion.esError === false &&
    desc.trasValidacion.pct === '100%' && desc.trasValidacion.fase === 'Proceso completado' &&
    desc.trasValidacion.msg === 'Tabla actualizada (1 registro)' &&
    desc.m1Delays.indexOf(6000) < 0 && desc.m1Delays.indexOf(10000) < 0,
    JSON.stringify({ delays: desc.m1Delays, msg: desc.trasValidacion.msg }));

  chk('B3 al reiniciar/abrir la app se restaura el último resultado de la empresa',
    desc.inicial.esProgreso === false &&
    desc.trasReinicio.esProgreso === true && desc.trasReinicio.esTerminado === true &&
    desc.trasReinicio.esError === false && desc.trasReinicio.pct === '100%' &&
    desc.trasReinicio.fase === 'Proceso completado' &&
    desc.trasReinicio.msg === 'Tabla actualizada (1 registro)' &&
    desc.trasReinicio.nodos.length === 4 &&
    desc.trasReinicio.nodos.every(function (c) { return /is-done/.test(c); }) &&
    desc.trasReinicio.detalleAbierto === false &&
    desc.trasReinicio.tabla.indexOf('Persona Descargada') >= 0 &&
    desc.m2Delays.indexOf(6000) < 0 && desc.m2Delays.indexOf(10000) < 0,
    JSON.stringify({ estado: desc.trasReinicio.msg, fase: desc.trasReinicio.fase }));

  chk('B4 el detalle flotante restaurado conserva las 4 fases, la empresa y los avisos',
    desc.detalleTrasReinicio.detalleAbierto === true &&
    desc.detalleTrasReinicio.detalleTitulo === 'Descarga completada' &&
    desc.detalleTrasReinicio.detalleEmpresa === 'Tempoactiva' &&
    desc.detalleTrasReinicio.detalleFases.length === 4 &&
    desc.detalleTrasReinicio.detalleFases.every(function (f) { return /is-done/.test(f.clase); }) &&
    desc.detalleTrasReinicio.detalleFases[1].logs.some(function (l) {
      return l.indexOf('Contrato de Tempoactiva elegido') >= 0;
    }),
    JSON.stringify(desc.detalleTrasReinicio.detalleFases.map(function (f) { return f.clase; })));

  // Error: se guarda y se restaura igual.
  {
    const almacenErr = crearAlmacenFake();
    const me1 = montarModulo(modulo, { almacen: almacenErr });
    await ticks(8);
    emitirProgreso(me1, { tipo: 'inicio', empresa: 'Tempoactiva', origen: 'manual', corrida: 10 });
    emitirProgreso(me1, { tipo: 'fase', empresa: 'Tempoactiva', corrida: 10, fase: 2, estado: 'running', pct: 32, mensaje: 'Buscando la pantalla de contratos…', nivel: 'warn' });
    emitirProgreso(me1, { tipo: 'fase', empresa: 'Tempoactiva', corrida: 10, fase: 2, estado: 'error', pct: null, mensaje: 'No se pudo elegir el contrato de Tempoactiva en el portal.', nivel: 'err' });
    emitirProgreso(me1, { tipo: 'fin', empresa: 'Tempoactiva', corrida: 10, ok: false, error: 'No se pudo elegir el contrato de Tempoactiva en el portal.' });
    await ticks(4);
    const errGuardado = almacenErr.llamadas.guardadas[almacenErr.llamadas.guardadas.length - 1];
    const me2 = montarModulo(modulo, { almacen: almacenErr });
    await ticks(12);
    const errRestaurado = snapshotUI(me2);
    me2.d.getElementById('kAutoBtn').click();
    const errDetalle = snapshotUI(me2);
    chk('B5 el error real se guarda y al reiniciar se restaura con su motivo y su nodo en error',
      !!errGuardado && errGuardado.descarga.estado === 'error' &&
      errGuardado.descarga.mensaje === 'No se pudo elegir el contrato de Tempoactiva en el portal.' &&
      errGuardado.descarga.fases[1].estado === 'error' &&
      errRestaurado.esError === true && errRestaurado.esTerminado === false &&
      errRestaurado.fase === 'Error en Consulta' &&
      errRestaurado.msg === 'No se pudo elegir el contrato de Tempoactiva en el portal.' &&
      /is-error/.test(errRestaurado.nodos[1]) &&
      errDetalle.detalleTitulo === 'La descarga no se pudo completar',
      JSON.stringify({ msg: errRestaurado.msg, fase: errRestaurado.fase }));
  }

  // El resultado BÁSICO que guarda el main (corrida automática con la vista
  // cerrada) también se restaura al abrir el 3.2.3.
  {
    const basico = {
      estado: 'terminado', empresa: 'Tempoactiva', fase: 4, pct: 100,
      mensaje: 'Excel descargado: Reporte.xls', inicioTs: 1000, finTs: 1300,
      origen: 'automatico', validado: false,
      fases: [
        { estado: 'done', mensaje: '', logs: [] },
        { estado: 'done', mensaje: '', logs: [] },
        { estado: 'done', mensaje: 'Excel descargado: Reporte.xls', logs: [{ hora: '', texto: 'Excel descargado: Reporte.xls', nivel: 'ok' }] },
        { estado: 'done', mensaje: 'Descarga completada', logs: [] }
      ]
    };
    const almacenBasico = crearAlmacenFake({ Tempoactiva: basico });
    const mb = montarModulo(modulo, { almacen: almacenBasico });
    await ticks(12);
    const uiBasico = snapshotUI(mb);
    chk('B6 también se restaura el resultado básico de una corrida automática hecha con la vista cerrada',
      uiBasico.esTerminado === true && uiBasico.msg === 'Excel descargado: Reporte.xls' &&
      uiBasico.pct === '100%' && uiBasico.tabla.indexOf('Persona Descargada') >= 0,
      JSON.stringify({ msg: uiBasico.msg, pct: uiBasico.pct }));
  }

  // Restaurar un error básico (fase 0) no inventa una fase: "Error en la descarga".
  {
    const basicoErr = {
      estado: 'error', empresa: 'Tempoactiva', fase: 0, pct: 0,
      mensaje: 'El portal de la ARL no respondio a tiempo.', inicioTs: 1000, finTs: 1100,
      origen: 'automatico', validado: false,
      fases: [
        { estado: 'error', mensaje: '', logs: [{ hora: '', texto: 'El portal de la ARL no respondio a tiempo.', nivel: 'err' }] },
        { estado: 'pending', mensaje: '', logs: [] },
        { estado: 'pending', mensaje: '', logs: [] },
        { estado: 'pending', mensaje: '', logs: [] }
      ]
    };
    const almacenBasicoErr = crearAlmacenFake({ Tempoactiva: basicoErr });
    const mbe = montarModulo(modulo, { almacen: almacenBasicoErr });
    await ticks(12);
    const uiBasicoErr = snapshotUI(mbe);
    chk('B7 un error básico restaurado dice "Error en la descarga" y muestra el motivo real',
      uiBasicoErr.esError === true &&
      uiBasicoErr.fase === 'Error en la descarga' &&
      uiBasicoErr.msg === 'El portal de la ARL no respondio a tiempo.',
      JSON.stringify({ fase: uiBasicoErr.fase, msg: uiBasicoErr.msg }));
  }

  // Cada empresa ve SU última descarga; una empresa sin historia queda en reposo.
  {
    const compartido = crearAlmacenFake({
      Tempoactiva: snapshotOk({ mensaje: 'Tabla actualizada (5 registros)', inicioTs: 100, finTs: 200 }),
      Temposum: snapshotError({ empresa: 'Temposum', mensaje: 'Fallo de Temposum', inicioTs: 300, finTs: 400 })
    });
    const mt = montarModulo(modulo, { empresa: 'Temposum', almacen: compartido });
    await ticks(12);
    const uiTemposum = snapshotUI(mt);
    const mc = montarModulo(modulo, { empresa: 'Cootracom', almacen: compartido });
    await ticks(12);
    const uiCootracom = snapshotUI(mc);
    chk('B8 el último resultado es POR EMPRESA: cada empresa ve el suyo y la que no tiene historia queda en reposo',
      uiTemposum.esError === true && uiTemposum.msg === 'Fallo de Temposum' &&
      uiTemposum.detalleEmpresa === 'Temposum' &&
      uiCootracom.esProgreso === false && uiCootracom.esError === false &&
      uiCootracom.esTerminado === false,
      JSON.stringify({ tempo: uiTemposum.msg, cootra: uiCootracom.esProgreso }));
  }

  // Lo guardado NO pisa una corrida en vivo de la misma empresa.
  {
    const almacenLento = crearAlmacenFake({
      Tempoactiva: snapshotOk({ mensaje: 'Resultado viejo', inicioTs: 1, finTs: 2 })
    });
    let resolverLeer = null;
    const promesaLeer = new Promise(function (resolver) { resolverLeer = resolver; });
    const mLento = montarModulo(modulo, {
      almacen: almacenLento,
      leerUltima: function () { return promesaLeer; }
    });
    await ticks(4);
    emitirProgreso(mLento, { tipo: 'inicio', empresa: 'Tempoactiva', origen: 'manual', corrida: 50 });
    emitirProgreso(mLento, { tipo: 'fase', empresa: 'Tempoactiva', corrida: 50, fase: 1, estado: 'running', pct: 4, mensaje: 'Abriendo el portal…', nivel: 'info' });
    resolverLeer({ success: true, data: { empresa: 'Tempoactiva', ultima: almacenLento.datos.Tempoactiva } });
    await ticks(10);
    const uiVivo = snapshotUI(mLento);
    chk('B9 una corrida en vivo no se pisa con el resultado guardado que llega después',
      uiVivo.esProgreso === true && uiVivo.esTerminado === false &&
      uiVivo.msg === 'Abriendo el portal…' && uiVivo.fase === 'Sesión',
      JSON.stringify({ fase: uiVivo.fase, msg: uiVivo.msg }));
  }

  // Si la vista se abrió con una corrida YA empezada (se perdió el inicio) y
  // había un resultado restaurado, las fases nuevas toman el control.
  {
    const almacenMedia = crearAlmacenFake({
      Tempoactiva: snapshotOk({ mensaje: 'Resultado viejo', inicioTs: 1, finTs: 2 })
    });
    const mMitad = montarModulo(modulo, { almacen: almacenMedia });
    await ticks(12);
    const uiAntesDeFase = snapshotUI(mMitad);
    emitirProgreso(mMitad, {
      tipo: 'fase', empresa: 'Tempoactiva', corrida: 77,
      fase: 2, estado: 'running', pct: 46, mensaje: 'Contrato de Tempoactiva elegido', nivel: 'ok'
    });
    const uiEnCurso = snapshotUI(mMitad);
    chk('B9b una corrida en vivo que ya había empezado reemplaza al resultado restaurado cuando llega una fase',
      uiAntesDeFase.esTerminado === true &&
      uiEnCurso.esProgreso === true && uiEnCurso.esTerminado === false &&
      uiEnCurso.fase === 'Consulta' &&
      uiEnCurso.msg === 'Contrato de Tempoactiva elegido',
      JSON.stringify({ antes: uiAntesDeFase.esTerminado, fase: uiEnCurso.fase, msg: uiEnCurso.msg }));
  }

  // Sin API de lectura o con error del IPC: queda en reposo sin romper nada.
  {
    const mSin = montarModulo(modulo, { leerUltima: function () { return Promise.reject(new Error('sin canal')); } });
    await ticks(10);
    const uiSin = snapshotUI(mSin);
    chk('B10 si el canal de la última descarga falla, el módulo queda en reposo sin romperse',
      uiSin.esProgreso === false && uiSin.esError === false &&
      uiSin.tabla.indexOf('Persona Descargada') >= 0,
      JSON.stringify(uiSin));
  }

  // ── C · Cableado ──────────────────────────────────────────────────────────

  chk('C1 el main registra el almacén de la última descarga y el reloj le pasa el resultado por empresa',
    mainJs.indexOf("require('./main/arl-ultima-descarga')") >= 0 &&
    mainJs.indexOf('registrarUltimaDescargaArl(app, {') >= 0 &&
    mainJs.indexOf('guardarResultadoEmpresa: function (empresa, res)') >= 0 &&
    mainJs.indexOf('ultimaDescargaArl.guardarResultadoEmpresa(empresa, res)') >= 0 &&
    /resolverCarpetaArl: async function/.test(mainJs));

  chk('C2 el preload expone los canales de leer y guardar la última descarga',
    preload.indexOf('arlUltimaDescargaLeer:') >= 0 &&
    preload.indexOf('arlUltimaDescargaGuardar:') >= 0 &&
    preload.indexOf("ipcRenderer.invoke('arl:ultima-descarga-leer'") >= 0 &&
    preload.indexOf("ipcRenderer.invoke('arl:ultima-descarga-guardar'") >= 0);

  chk('C3 el módulo declara los canales nuevos y la función de la última descarga',
    indexMod.indexOf("'arl:ultima-descarga-leer'") >= 0 &&
    indexMod.indexOf("'arl:ultima-descarga-guardar'") >= 0 &&
    indexMod.indexOf('📦1254') >= 0 &&
    modulo.indexOf('arlUltimaDescargaLeer') >= 0 &&
    modulo.indexOf('arlUltimaDescargaGuardar') >= 0);

  chk('C4 el módulo ya no tiene el auto-ocultado viejo y restaura al abrir',
    modulo.indexOf('_programarOcultarProgreso') < 0 &&
    modulo.indexOf('ocultarTemporizador') < 0 &&
    /function cargarUltimaDescarga\(\)/.test(modulo) &&
    /cargarUltimaDescarga\(\);/.test(modulo) &&
    /function _persistirUltimaDescarga\(\)/.test(modulo));

  chk('C5 cache-bust: el token del módulo se bumpeó (📦1254)',
    renderer.indexOf("const TOKEN = 'RES-20261222-v14-ultima-descarga-1254';") >= 0 &&
    renderer.indexOf('RES-20261221-v13-desplegable-hora-1250') < 0);

  // EOL: renderer sigue todo CRLF y los archivos nuevos/tocados en LF siguen LF.
  chk('C6 el EOL de los archivos tocados no cambió (renderer CRLF; main/módulo LF)',
    (function () {
      const rawRenderer = fs.readFileSync(F_RENDERER, 'utf8');
      const lfRenderer = (rawRenderer.match(/(?<!\r)\n/g) || []).length;
      const crlfRenderer = (rawRenderer.match(/\r\n/g) || []).length;
      const rawAlmacen = fs.readFileSync(F_ALMACEN, 'utf8');
      const crlfAlmacen = (rawAlmacen.match(/\r\n/g) || []).length;
      const rawModulo = fs.readFileSync(F_MODULO, 'utf8');
      const crlfModulo = (rawModulo.match(/\r\n/g) || []).length;
      return lfRenderer === 0 && crlfRenderer > 7000 && crlfAlmacen === 0 && crlfModulo === 0;
    })());

  const prohibido = /[\u0400-\u04FF\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/;
  chk('C7 los archivos tocados no tienen CJK, cirílico ni hangul', function () {
    const fuentes = [almacenSrc, progSrc, mainJs, preload, renderer, modulo, html, indexMod, leer(__filename)];
    return fuentes.every(function (s) { return !prohibido.test(s); });
  });

  // ── D · Mordidas ──────────────────────────────────────────────────────────

  // D1: si el terminal no persiste el resultado, al reiniciar se pierde.
  const modSinPersistir = modulo.replace(
    '    _detenerRelojProgreso();\n    _persistirUltimaDescarga();\n    pintarProgreso();\n  }\n\n  function _finProgresoArl',
    '    _detenerRelojProgreso();\n    /* mordida: sin persistir */\n    pintarProgreso();\n  }\n\n  function _finProgresoArl'
  );
  chk('D1 la mordida: sin persistir el resultado, el reinicio se muerde', modSinPersistir !== modulo, 'mutación aplicada');
  const descSinPersistir = await escenarioDescargaYReinicio(modSinPersistir);
  chk('D1b el resultado no quedó guardado y al reiniciar el botón vuelve a reposo',
    descSinPersistir.almacen.llamadas.guardadas.length === 0 &&
    descSinPersistir.trasReinicio.esProgreso === false,
    JSON.stringify({ guardadas: descSinPersistir.almacen.llamadas.guardadas.length,
      reinicio: descSinPersistir.trasReinicio.esProgreso }));

  // D2: si al abrir no se carga la última descarga, no se restaura nada.
  const modSinCargar = modulo.replace('    cargarUltimaDescarga();\n', '    /* mordida: sin restaurar */\n');
  chk('D2 la mordida: sin cargar la última descarga al abrir, el reinicio se muerde',
    modSinCargar !== modulo, 'mutación aplicada');
  const descSinCargar = await escenarioDescargaYReinicio(modSinCargar);
  chk('D2b el resultado se guardó pero al reiniciar el botón vuelve a reposo',
    descSinCargar.almacen.llamadas.guardadas.length >= 1 &&
    descSinCargar.trasReinicio.esProgreso === false,
    JSON.stringify({ guardadas: descSinCargar.almacen.llamadas.guardadas.length,
      reinicio: descSinCargar.trasReinicio.esProgreso }));

  // D3: si el almacén deja de guardar por empresa, una pisa a la otra.
  const almacenSinEmpresa = almacenSrc.replace(
    '    return String(empresa === undefined || empresa === null ? \'\' : empresa).trim();',
    "    return 'unica';"
  );
  chk('D3 la mordida: sin clave por empresa, el aislamiento se muerde',
    almacenSinEmpresa !== almacenSrc, 'mutación aplicada');
  const ASinEmpresa = cargarAlmacen(almacenSinEmpresa);
  const archivoSinEmpresa = path.join(tmpDir, 'almacen-sin-empresa.json');
  const ase = ASinEmpresa.crearAlmacenUltimaDescarga({ archivo: archivoSinEmpresa, log: function () {} });
  await ase.guardar('Tempoactiva', snapshotOk({ mensaje: 'De Tempoactiva' }));
  await ase.guardar('Temposum', snapshotOk({ empresa: 'Temposum', mensaje: 'De Temposum' }));
  const leidaSinEmpresa = await ase.leer('Tempoactiva');
  chk('D3b con una sola clave, leer Tempoactiva devuelve lo de Temposum',
    !!leidaSinEmpresa && leidaSinEmpresa.mensaje === 'De Temposum');

  // D4: si el básico del main pisa al rico de la vista, la validación se pierde.
  const almacenSinGuard = almacenSrc.replace(
    '    if (actual && actual.validado && !nueva.validado &&\n        Number(actual.inicioTs || 0) >= Number(nueva.inicioTs || 0)) {\n      return true;\n    }',
    '    /* mordida: el basico pisa al rico */'
  );
  chk('D4 la mordida: sin la regla del rico vs básico, la carrera se muerde',
    almacenSinGuard !== almacenSrc, 'mutación aplicada');
  const ASinGuard = cargarAlmacen(almacenSinGuard);
  const archivoSinGuard = path.join(tmpDir, 'almacen-sin-guard.json');
  const asg = ASinGuard.crearAlmacenUltimaDescarga({ archivo: archivoSinGuard, log: function () {} });
  await asg.guardar('Tempoactiva', snapshotOk({ inicioTs: 1000, finTs: 1500 }));
  await asg.guardarResultadoEmpresa('Tempoactiva', {
    ok: true, mensaje: 'Descargado.xls', inicioTs: 990, finTs: 2000, motivo: 'programada'
  });
  const pisada = await asg.leer('Tempoactiva');
  chk('D4b el resultado rico queda pisado por el básico de la misma corrida',
    !!pisada && pisada.mensaje === 'Excel descargado: Descargado.xls' && pisada.validado === false);

  // D5: si el main no cablea el guardado por empresa, la corrida no deja historia.
  const mainSinCable = mainJs.replace(
    '    guardarResultadoEmpresa: function (empresa, res) {\n      return ultimaDescargaArl.guardarResultadoEmpresa(empresa, res);\n    },',
    '    /* mordida: sin cable del guardado */'
  );
  chk('D5 la mordida: sin el cable del guardado en el programador, C1 se muerde',
    mainSinCable !== mainJs &&
    mainSinCable.indexOf('guardarResultadoEmpresa: function (empresa, res)') < 0);

  // D6: si el preload pierde el canal de guardar, la vista no puede persistir.
  const preloadSinGuardar = preload.replace('arlUltimaDescargaGuardar:', 'arlUltimaDescargaGuardarX:');
  chk('D6 la mordida: sin el canal de guardar en el preload, C2 se muerde',
    preloadSinGuardar !== preload &&
    preloadSinGuardar.indexOf('arlUltimaDescargaGuardar:') < 0);

  correr();
})().catch(function (err) {
  console.error(err);
  process.exit(1);
});

function requiereProg() {
  return require(F_PROG);
}
