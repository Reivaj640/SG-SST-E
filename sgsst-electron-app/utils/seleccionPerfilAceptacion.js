// 📦1175 · El motor de los PARÁMETROS DE ACEPTACIÓN.
//
// El informe del proveedor NO trae veredicto ("ninguna dimensión o patrón en
// DISC es mejor o peor que otras"): los criterios tienen que ser de la
// EMPRESA, escritos, versionados y aplicados igual a todos. Este archivo es
// solo la comparación: recibe lo que trae el informe y lo que pide el
// perfil, y devuelve si se cumple y POR QUÉ.
//
// Los criterios se escriben con los NIVELES del informe (Bajo · Medio ·
// Alto · Muy alto), no con números: el que los escribe piensa en niveles y
// el informe los trae en niveles.
//
// NO inventa: si un dato no está en el informe, el criterio queda
// "no evaluable" y NO cuenta como incumplimiento (no se puede incumplir
// algo que no se midió). Si el perfil no define ningún criterio, no hay
// evaluación: el veredicto es de la persona.
//
// Uso: node utils/seleccionPerfilAceptacion.js
'use strict';

// Los dos vocabularios de niveles del informe. El DISC va de Bajo a Muy
// alto; el ranking de anclas usa "Moderado" donde el DISC usa "Medio".
var NIVELES_DISC = ['Bajo', 'Medio', 'Alto', 'Muy alto'];
var NIVELES_ANCLA = ['Bajo', 'Moderado', 'Alto', 'Muy alto'];

var DIMENSIONES = [
  { clave: 'd', nombre: 'Dominancia' },
  { clave: 'i', nombre: 'Influencia' },
  { clave: 's', nombre: 'Serenidad' },
  { clave: 'c', nombre: 'Cumplimiento' }
];

// "Medio" y "Moderado" son la misma banda escrita de dos formas: el
// informe usa una y el otro la usa el usuario. El sinonimo es SOLO de
// las ANCLAS: el DISC del informe usa "Medio" (su palabra propia).
var SINONIMOS_ANCLA = { medio: 'Moderado', moderado: 'Moderado' };

function limpiar(s) {
  return String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
}

// Quita acentos y baja a minúsculas: para comparar sin que "Alto" y "ALTO"
// sean dos bandas distintas.
function clave(s) {
  return limpiar(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

// El nivel canónico de una banda. Devuelve null si no es una banda
// conocida: un nivel desconocido NO se puede comparar.
function normalizarNivel(nivel, tipo) {
  var lista = tipo === 'ancla' ? NIVELES_ANCLA : NIVELES_DISC;
  var k = clave(nivel);
  if (!k) return null;
  if (tipo === 'ancla' && SINONIMOS_ANCLA[k]) k = clave(SINONIMOS_ANCLA[k]);
  for (var i = 0; i < lista.length; i++) {
    if (clave(lista[i]) === k) return lista[i];
  }
  return null;
}

// Compara dos niveles del mismo tipo. -1 si a < b, 0 si son iguales, 1 si
// a > b, y null si alguno de los dos no se reconoce.
function compararNiveles(a, b, tipo) {
  var na = normalizarNivel(a, tipo);
  var nb = normalizarNivel(b, tipo);
  if (!na || !nb) return null;
  var lista = tipo === 'ancla' ? NIVELES_ANCLA : NIVELES_DISC;
  var ia = lista.indexOf(na);
  var ib = lista.indexOf(nb);
  if (ia < 0 || ib < 0) return null;
  if (ia < ib) return -1;
  if (ia > ib) return 1;
  return 0;
}

// Las anclas del informe se buscan por nombre tolerante (sin acentos y sin
// distinctions de mayusculas): el PDF parte los nombres.
function buscarAncla(anclas, nombre) {
  var objetivo = clave(nombre);
  if (!objetivo) return null;
  var lista = Array.isArray(anclas) ? anclas : [];
  for (var i = 0; i < lista.length; i++) {
    var a = lista[i] || {};
    if (clave(a.nombre) === objetivo) return a;
  }
  return null;
}

// Las letras dominantes del informe: "S, C" -> ['S','C'].
function letrasDominantes(texto) {
  var out = [];
  var s = String(texto || '');
  for (var i = 0; i < s.length; i++) {
    var c = s.charAt(i).toUpperCase();
    if (c === 'D' || c === 'I' || c === 'S' || c === 'C') {
      if (out.indexOf(c) < 0) out.push(c);
    }
  }
  return out;
}

function recortar(s, max) {
  var t = String(s || '');
  if (t.length <= max) return t;
  return t.slice(0, max - 1).replace(/[\s;,\-]+$/, '') + '…';
}

/**
 * Compara el informe contra el perfil de aceptación.
 *
 * @param {object} datos   la salida del extractor ({disc, anclas, dominantes, patron})
 * @param {object} perfil  {perfilDisc, discMin, discMax, anclasMin, dominantesReq,
 *                          dominantesExcl, patronReq, version}
 * @returns {object|null} {cumple, criterios, motivo, perfilVersion} o null si
 *                         no hay perfil o el perfil no define ningún criterio.
 */
function evaluarPerfil(datos, perfil) {
  if (!datos || !perfil) return null;
  var criterios = [];
  var version = perfil.version == null ? null : perfil.version;
  var p = limpiar(perfil.perfilDisc) || 'laboral';

  // ── 1 · el DISC: un mínimo y/o un máximo por dimensión ─────────────
  DIMENSIONES.forEach(function (dim) {
    var del = datos.disc && datos.disc[dim.clave] ? datos.disc[dim.clave][p] : null;
    if (!del) return;
    var nivel = normalizarNivel(del.nivel, 'disc');
    var etiqueta = dim.nombre + ' (' + dim.clave.toUpperCase() + ')';
    var valorTxt = (nivel || 'nivel desconocido') +
      (del.valor == null ? '' : ' (' + del.valor + ')');

    var min = perfil.discMin ? perfil.discMin[dim.clave] : null;
    if (min) {
      var cmpMin = compararNiveles(nivel, min, 'disc');
      criterios.push({
        clave: 'discMin.' + dim.clave,
        etiqueta: etiqueta,
        valor: valorTxt,
        exigido: 'mínimo ' + limpiar(min),
        ok: cmpMin === null ? null : cmpMin >= 0
      });
    }
    var max = perfil.discMax ? perfil.discMax[dim.clave] : null;
    if (max) {
      var cmpMax = compararNiveles(nivel, max, 'disc');
      criterios.push({
        clave: 'discMax.' + dim.clave,
        etiqueta: etiqueta,
        valor: valorTxt,
        exigido: 'máximo ' + limpiar(max),
        ok: cmpMax === null ? null : cmpMax <= 0
      });
    }
  });

  // ── 2 · las anclas: el nivel mínimo de cada una ────────────────────
  var reqAnclas = Array.isArray(perfil.anclasMin) ? perfil.anclasMin : [];
  reqAnclas.forEach(function (req) {
    var nombre = limpiar(req && req.nombre);
    if (!nombre) return;
    var reqNivel = limpiar(req.nivel);
    if (!reqNivel) return;
    var an = buscarAncla(datos.anclas, nombre);
    if (!an) {
      // El informe no trae esa ancla: no se puede medir, no se incumple.
      criterios.push({
        clave: 'ancla.' + nombre,
        etiqueta: nombre,
        valor: 'no aparece en el informe',
        exigido: 'mínimo ' + reqNivel,
        ok: null
      });
      return;
    }
    var nivel = normalizarNivel(an.nivel, 'ancla');
    var cmp = compararNiveles(nivel, reqNivel, 'ancla');
    criterios.push({
      clave: 'ancla.' + nombre,
      etiqueta: nombre,
      valor: (nivel || 'nivel desconocido') +
        (an.puntaje == null ? '' : ' (' + an.puntaje + ')'),
      exigido: 'mínimo ' + reqNivel,
      ok: cmp === null ? null : cmp >= 0
    });
  });

  // ── 3 · las dimensiones dominantes ─────────────────────────────────
  var letras = letrasDominantes(datos.dominantes);
  var reqDom = Array.isArray(perfil.dominantesReq) ? perfil.dominantesReq : [];
  if (reqDom.length) {
    var faltan = [];
    reqDom.forEach(function (l) {
      var L = String(l || '').trim().toUpperCase();
      if (L && letras.indexOf(L) < 0) faltan.push(L);
    });
    criterios.push({
      clave: 'dominantesReq',
      etiqueta: 'Dimensiones dominantes',
      valor: letras.length ? letras.join(', ') : 'sin dominantes',
      exigido: 'debe incluir ' + reqDom.join(', '),
      ok: faltan.length ? false : true
    });
  }
  var excDom = Array.isArray(perfil.dominantesExcl) ? perfil.dominantesExcl : [];
  if (excDom.length) {
    var presentes = [];
    excDom.forEach(function (l) {
      var L = String(l || '').trim().toUpperCase();
      if (L && letras.indexOf(L) >= 0) presentes.push(L);
    });
    criterios.push({
      clave: 'dominantesExcl',
      etiqueta: 'Dimensiones dominantes',
      valor: letras.length ? letras.join(', ') : 'sin dominantes',
      exigido: 'no puede incluir ' + excDom.join(', '),
      ok: presentes.length ? false : true
    });
  }

  // ── 4 · el patrón clásico ──────────────────────────────────────────
  var reqPat = Array.isArray(perfil.patronReq) ? perfil.patronReq : [];
  if (reqPat.length) {
    var patron = limpiar(datos.patron);
    var okPat = false;
    reqPat.forEach(function (x) {
      if (clave(x) === clave(patron)) okPat = true;
    });
    criterios.push({
      clave: 'patronReq',
      etiqueta: 'Patrón clásico',
      valor: patron || 'sin patrón',
      exigido: 'debe ser ' + reqPat.join(' o '),
      ok: patron ? okPat : null
    });
  }

  // Un perfil SIN criterios no evalúa nada: el veredicto es de la persona.
  if (!criterios.length) return null;

  // Un criterio no evaluable (el dato no estaba) NO cuenta como
  // incumplimiento: no se puede incumplir lo que no se midió.
  var incumplidos = criterios.filter(function (c) { return c.ok === false; });
  var cumple = incumplidos.length === 0;

  var etiquetaVersion = version == null ? '' : ' (v' + version + ')';
  var motivo;
  if (cumple) {
    var cumplidos = criterios.filter(function (c) { return c.ok === true; });
    var nombres = cumplidos.slice(0, 3).map(function (c) { return c.etiqueta; }).join(', ');
    motivo = 'Cumple el perfil de aceptación' + etiquetaVersion + ' (' +
      cumplidos.length + ' de ' + criterios.length + ' criterios' +
      (nombres ? ': ' + nombres : '') + ').';
  } else {
    var partes = incumplidos.slice(0, 3).map(function (c) {
      return c.etiqueta + ' ' + c.valor + ' (exige ' + c.exigido + ')';
    }).join('; ');
    if (incumplidos.length > 3) partes += '; +' + (incumplidos.length - 3) + ' más';
    motivo = 'No cumple el perfil de aceptación' + etiquetaVersion + ': ' + partes + '.';
  }

  return {
    cumple: cumple,
    criterios: criterios,
    incumplidos: incumplidos.map(function (c) { return c.clave; }),
    motivo: recortar(motivo, 280),
    perfilVersion: version,
    perfilDisc: p
  };
}

module.exports = {
  NIVELES_DISC: NIVELES_DISC,
  NIVELES_ANCLA: NIVELES_ANCLA,
  DIMENSIONES: DIMENSIONES,
  normalizarNivel: normalizarNivel,
  compararNiveles: compararNiveles,
  buscarAncla: buscarAncla,
  letrasDominantes: letrasDominantes,
  evaluarPerfil: evaluarPerfil
};
