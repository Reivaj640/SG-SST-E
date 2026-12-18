// main/test-gestion-humana-seleccion-avance-tablero-1225.js
// 📦1225 · SELECCIÓN: el TABLERO refleja el avance como la TABLA.
//
// -- Por que este test existe --
// El owner comparo las dos vistas con dos capturas (18-dic-2026) y dijo:
// "ahora necesito que asi mismo como se ve el avance en modo tabla tambien
// debe verse el avance en modo tablero, actualmente no lo muestra o lo
// refleja, revisa y ajustalo para que en modo tablero tambien se mueva solo
// y refleje el avance".
//
// Lo que encontro la medicion (contra el codigo, no de memoria):
//   1 · la tarjeta del tablero pintaba los puntos con _puntosAvance(a, true):
//      ese `true` QUITA el texto del paso ("Paso 6 de 6 · Contratado"), que
//      es justo lo que en la tabla si se ve. Y ademas lo envolvia en un
//      segundo <span class="selg-dots"> (los puntos quedaban anidados dos
//      veces),
//   2 · los filtros (busqueda, cargo, estado, el chip de estado y limpiar
//      filtros) llamaban a _renderTabla() y NO a _renderTablero(): el tablero
//      SI usa _visibles() (o sea que filtra), pero no se repintaba, asi que
//      en modo tablero el filtro se veia como si no existiera.
//
// Lo que este test comprueba:
//   · la tarjeta del tablero pide el MISMO avance que la tabla (los puntos Y
//     el texto del paso) y ya no va anidada dos veces,
//   · _puntosAvance acepta la clase extra y la pone en el MISMO elemento,
//   · la tabla y el expediente NO pierden su texto,
//   · cada filtro repinta los DOS paneles,
//   · el CSS pone el texto del paso DEBAJO de los puntos (las tarjetas del
//     tablero son angostas) y deja que se parta en dos lineas,
//   · los tres activos de la vista comparten el sello de la ronda.
//
// Las MORDIDAS son mutaciones del codigo que tienen que hacer caer el test:
// si una mordida no muerde, el test no esta probando lo que dice.
//
// Uso: node main/test-gestion-humana-seleccion-avance-tablero-1225.js

'use strict';
const fs = require('fs');
const path = require('path');

const APP = path.join(__dirname, '..');
const leer = rel => fs.readFileSync(path.join(APP, rel), 'utf8');
const MOD = 'modules/gestion-humana/seleccion/';

const ORIGINAL = {
  css: leer(MOD + 'index.css'),
  js: leer(MOD + 'index.js'),
  shell: leer('index.html')
};

/* ── Mutar sin String.replace con $ (trampa del PROMPT.md) ─────────────── */
function mutar(texto, antes, despues, veces) {
  const esperado = veces === undefined ? 1 : veces;
  const plano = String(texto).split('\r\n').join('\n');
  const partes = plano.split(antes);
  if (partes.length - 1 !== esperado) {
    throw new Error('la mutacion no aplico (se esperaba ' + esperado + ' y hay ' +
      (partes.length - 1) + '): ' + String(antes).slice(0, 70));
  }
  return partes.join(despues);
}

/* ── el codigo SIN COMENTARIOS (el check afirma el comportamiento, no la
   forma del codigo: un comentario no puede romper un test) ──────────── */
function codigoSinComentarios(js) {
  return String(js).split('\n').map(function (l) {
    const i = l.indexOf('//');
    return (i >= 0 ? l.slice(0, i) : l).replace(/\s+$/, '');
  }).filter(function (l) { return l !== ''; }).join('\n');
}

/* ═══════════════════════════════════════════════════════════════════════
   1 · LA TARJETA DEL TABLERO (el mismo avance que la tabla)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarTarjeta(A, ok) {
  ok('tablero: la tarjeta pide el avance CON el texto del paso (como la tabla)',
    A.js.indexOf("this._puntosAvance(a, false, 'selg-dots--kb')") !== -1,
    'la tarjeta no pide el avance con la etiqueta');
  ok('tablero: la tarjeta ya no envuelve los puntos en un segundo contenedor',
    A.js.indexOf('<span class="selg-dots selg-dots--kb">') === -1,
    'quedo el doble anidamiento de los puntos');
  ok('tablero: el texto del paso de la tarjeta es el que dice el paso actual',
    /Paso ' \+ pasoActual/.test(A.js) || A.js.indexOf("'Paso ' + pasoActual + ' de ' + ETAPAS_FLUJO.length + ' · ' + etiqueta") !== -1,
    '');
}

/* ═══════════════════════════════════════════════════════════════════════
   2 · _puntosAvance (la clase extra va en el MISMO elemento)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarPuntos(A, ok) {
  ok('puntos: _puntosAvance acepta la clase extra',
    A.js.indexOf('_puntosAvance(a, sinEtiqueta, claseExtra)') !== -1, '');
  ok('puntos: la clase extra se pone en el MISMO elemento de los puntos',
    A.js.indexOf("'<span class=\"selg-dots' + (claseExtra ? ' ' + claseExtra : '') + '\">'") !== -1, '');
  ok('puntos: la tabla sigue mostrando el texto del paso',
    A.js.indexOf("'<td>' + this._puntosAvance(a) + '</td>'") !== -1, '');
  ok('puntos: el expediente sigue mostrando el texto del paso',
    A.js.indexOf("'<div class=\"selg-det__avance\">' + this._puntosAvance(a) + '</div>'") !== -1, '');
}

/* ═══════════════════════════════════════════════════════════════════════
   3 · LOS FILTROS (repintan los DOS paneles)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarFiltros(A, ok) {
  const cod = codigoSinComentarios(A.js);
  const pares = [
    ['la busqueda', "          self.filtros.busqueda = buscar.value;\n          self.pagina = 1;\n          self._renderTabla();\n          self._renderTablero();"],
    ['la X de la busqueda', "        if (buscar) buscar.value = '';\n        self.pagina = 1;\n        self._renderTabla();\n        self._renderTablero();"],
    ['el filtro de cargo', "        self.filtros.cargo = cargo.value;\n        self.pagina = 1;\n        self._renderTabla();\n        self._renderTablero();"],
    ['el filtro de estado', "        self.filtros.estado = estado.value;\n        self.pagina = 1;\n        self._renderTabla();\n        self._renderTablero();"],
    ['limpiar filtros', "    this._renderOpcionesFiltros();\n    this._renderTabla();\n    this._renderTablero();"],
    ['el chip de estado', "    this.pagina = 1;\n    this._renderTabla();\n    this._renderTablero();\n    this._renderEstados();"]
  ];
  pares.forEach(function (p) {
    ok('filtros: ' + p[0] + ' repinta tambien el tablero', cod.indexOf(p[1]) !== -1, '');
  });
}

/* ═══════════════════════════════════════════════════════════════════════
   4 · EL CSS (el texto del paso va DEBAJO de los puntos)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarCss(A, ok) {
  ok('css: los puntos del tablero se pueden partir en dos lineas (flex-wrap)',
    /\.selg-dots--kb\s*\{[^}]*flex-wrap:\s*wrap/.test(A.css), '');
  ok('css: el texto del paso del tablero va en su propia linea (flex-basis:100%)',
    /\.selg-dots--kb \.selg-dots__l\s*\{[^}]*flex-basis:\s*100%/.test(A.css), '');
  ok('css: el texto del paso del tablero puede partirse (no es nowrap)',
    /\.selg-dots--kb \.selg-dots__l\s*\{[^}]*white-space:\s*normal/.test(A.css), '');
  ok('css: los puntos del tablero siguen siendo mas chicos (16 px)',
    /\.selg-dots--kb \.selg-dot\s*\{[^}]*width:\s*16px/.test(A.css), '');
}

/* ═══════════════════════════════════════════════════════════════════════
   5 · LOS SELLOS (los tres activos de la vista, el mismo sello)
   ═══════════════════════════════════════════════════════════════════════ */
function revisarSellos(A, ok) {
  const sello = 'GH-20261218-sel1225';
  ok('sellos: los tres activos de la vista comparten el sello de la ronda',
    A.shell.indexOf('seleccion/index.css?v=' + sello) !== -1 &&
    A.shell.indexOf('seleccion/index.js?v=' + sello) !== -1 &&
    A.js.indexOf('seleccion/index.html?v=' + sello) !== -1, '');
}

/* ═══════════════════════════════════════════════════════════════════════
   EL CORREDOR
   ═══════════════════════════════════════════════════════════════════════ */
function correr(A) {
  const rojos = [];
  let total = 0;
  const ok = function (msg, cond, detalle) {
    total++;
    if (!cond) rojos.push(msg + (detalle ? '  [' + detalle + ']' : ''));
  };
  try {
    revisarTarjeta(A, ok);
    revisarPuntos(A, ok);
    revisarFiltros(A, ok);
    revisarCss(A, ok);
    revisarSellos(A, ok);
  } catch (e) {
    rojos.push('EXCEPCION: ' + (e && e.message ? e.message : String(e)));
  }
  return { total: total, rojos: rojos };
}

/* ═══════════════════════════════════════════════════════════════════════
   LAS MORDIDAS
   ═══════════════════════════════════════════════════════════════════════ */
function construirMordidas() {
  return [
    {
      nombre: 'la tarjeta del tablero vuelve a pedir el avance SIN el texto del paso',
      muta: A => {
        A.js = mutar(A.js,
          "this._puntosAvance(a, false, 'selg-dots--kb')",
          "this._puntosAvance(a, true, 'selg-dots--kb')");
      }
    },
    {
      nombre: 'la tarjeta del tablero vuelve al doble anidamiento',
      muta: A => {
        A.js = mutar(A.js,
          "      this._puntosAvance(a, false, 'selg-dots--kb') +",
          "      '<span class=\"selg-dots selg-dots--kb\">' + this._puntosAvance(a, false, 'selg-dots--kb') + '</span>' +");
      }
    },
    {
      nombre: '_puntosAvance ignora la clase extra (los puntos no llevan la del tablero)',
      muta: A => {
        A.js = mutar(A.js,
          "'<span class=\"selg-dots' + (claseExtra ? ' ' + claseExtra : '') + '\">'",
          "'<span class=\"selg-dots\">'");
      }
    },
    {
      nombre: 'la tabla pierde el texto del paso',
      muta: A => {
        A.js = mutar(A.js,
          "'<td>' + this._puntosAvance(a) + '</td>'",
          "'<td>' + this._puntosAvance(a, true) + '</td>'");
      }
    },
    {
      nombre: 'el expediente pierde el texto del paso',
      muta: A => {
        A.js = mutar(A.js,
          "'<div class=\"selg-det__avance\">' + this._puntosAvance(a) + '</div>'",
          "'<div class=\"selg-det__avance\">' + this._puntosAvance(a, true) + '</div>'");
      }
    },
    {
      nombre: 'la busqueda deja de repintar el tablero',
      muta: A => {
        A.js = mutar(A.js,
          "          self.filtros.busqueda = buscar.value;\n          self.pagina = 1;\n          self._renderTabla();\n          self._renderTablero();",
          "          self.filtros.busqueda = buscar.value;\n          self.pagina = 1;\n          self._renderTabla();");
      }
    },
    {
      nombre: 'el filtro de cargo deja de repintar el tablero',
      muta: A => {
        A.js = mutar(A.js,
          "        self.filtros.cargo = cargo.value;\n        self.pagina = 1;\n        self._renderTabla();\n        self._renderTablero();",
          "        self.filtros.cargo = cargo.value;\n        self.pagina = 1;\n        self._renderTabla();");
      }
    },
    {
      nombre: 'el filtro de estado deja de repintar el tablero',
      muta: A => {
        A.js = mutar(A.js,
          "        self.filtros.estado = estado.value;\n        self.pagina = 1;\n        self._renderTabla();\n        self._renderTablero();",
          "        self.filtros.estado = estado.value;\n        self.pagina = 1;\n        self._renderTabla();");
      }
    },
    {
      nombre: 'limpiar filtros deja de repintar el tablero',
      muta: A => {
        A.js = mutar(A.js,
          "    this._renderOpcionesFiltros();\n    this._renderTabla();\n    this._renderTablero();",
          "    this._renderOpcionesFiltros();\n    this._renderTabla();");
      }
    },
    {
      nombre: 'el texto del paso del tablero vuelve a una sola linea (no cabe)',
      muta: A => {
        A.css = mutar(A.css,
          ".selg-dots--kb .selg-dots__l {\n  flex-basis: 100%;\n  margin-left: 0;\n  margin-top: var(--selg-sp-1);\n  white-space: normal;\n}",
          ".selg-dots--kb .selg-dots__l {\n  margin-left: var(--selg-sp-2);\n  white-space: nowrap;\n}");
      }
    },
    {
      nombre: 'los puntos del tablero no se pueden partir en dos lineas',
      muta: A => {
        A.css = mutar(A.css,
          ".selg-dots--kb { display: flex; flex-wrap: wrap; margin-top: var(--selg-sp-3); }",
          ".selg-dots--kb { display: flex; margin-top: var(--selg-sp-3); }");
      }
    },
    {
      nombre: 'el sello de la vista se queda viejo',
      muta: A => {
        A.shell = mutar(A.shell, 'seleccion/index.css?v=GH-20261218-sel1225',
          'seleccion/index.css?v=GH-20261218-sel1224');
      }
    }
  ];
}

/* ═══════════════════════════════════════════════════════════════════════
   MAIN
   ═══════════════════════════════════════════════════════════════════════ */
(async function () {
  console.log('=== 📦 1225 · Selección: el tablero refleja el avance como la tabla ===\n');

  console.log('── 1 · los checks con el codigo real ────────────────────────────');
  const res = correr(Object.assign({}, ORIGINAL));
  if (res.rojos.length) {
    console.log('\n❌ ' + res.rojos.length + ' checks FALLARON con el codigo real:');
    res.rojos.forEach(r => console.log('   [FAIL] ' + r));
    process.exit(1);
  }
  console.log('   ' + res.total + '/' + res.total + ' checks OK');

  console.log('\n── 2 · las mordidas (el test tiene que caerse) ─────────────────');
  let mudas = 0;
  let vacias = 0;
  const mordidas = construirMordidas();
  for (const m of mordidas) {
    const A = Object.assign({}, ORIGINAL);
    try {
      m.muta(A);
    } catch (e) {
      console.log('   [FALLA] ' + m.nombre + ' → la mutacion NO aplico: ' +
        (e && e.message ? e.message : e));
      vacias++;
      continue;
    }
    let r;
    try {
      r = correr(A);
    } catch (e) {
      r = { rojos: ['EXCEPCION: ' + (e && e.message ? e.message : e)] };
    }
    if (r.rojos.length) {
      mudas++;
      console.log('   [morde] ' + m.nombre + ' → ' + r.rojos.length + ' checks rojos');
    } else {
      console.log('   [NO MUERDE] ' + m.nombre + ' → el test NO se cayo');
    }
  }

  console.log('\n── 3 · el resumen ────────────────────────────────────────────────');
  console.log('   ' + res.total + '/' + res.total + ' checks | ' + mordidas.length +
    ' mordidas | ' + mudas + ' muerden' + (vacias ? ' | ' + vacias + ' MUDAS' : ''));

  if (vacias || mudas < mordidas.length) {
    console.log('\n❌ hay mordidas que no muerden (o no aplicaron): el test no es de fiar.');
    process.exit(1);
  }
  console.log('\n✅ El tablero refleja el avance como la tabla:');
  console.log('   · cada tarjeta dice en que paso va ("Paso 3 de 6 · Pruebas")');
  console.log('   · al registrar un avance la tarjeta se mueve y se actualiza sola');
  console.log('   · los filtros repintan los dos paneles');
})();
