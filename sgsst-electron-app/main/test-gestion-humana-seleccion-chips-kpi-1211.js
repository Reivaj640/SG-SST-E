// main/test-gestion-humana-seleccion-chips-kpi-1211.js
// 📦1211 · SELECCIÓN: los chips de los KPIs dicen la verdad y respetan el período.
//
// -- Por qué este test existe --
// El owner revisó las tarjetas de Selección de Aseplus (Diciembre 2026) y
// preguntó si los números eran reales. Los VALORES sí lo eran (9 / 1 / 0 / 8),
// pero dos CHIPS engañaban:
//   1) "Pruebas pendientes" decía "8 con pruebas" con la resta
//      (aspirantes - pendientes). En realidad 5 tenían la prueba realizada y
//      3 procesos cerrados nunca la marcaron. Ahora el chip cuenta lo que el
//      dato dice: "5 realizadas".
//   2) "Exámenes por coordinar" valía 0 pero el chip decía "01-12": recorría
//      TODOS los aspirantes de la empresa (incluido Noviembre) y no excluía
//      los procesos cerrados. Ahora respeta el período elegido y el mismo
//      criterio del KPI: en Diciembre dice "Al día" y en Noviembre "01-12".
//
// Las MORDIDAS son mutaciones del código que tienen que hacer caer el test:
// si una mordida no muerde, el test no está probando lo que dice.
//
// Uso: node main/test-gestion-humana-seleccion-chips-kpi-1211.js

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const APP = path.join(__dirname, '..');
const leer = rel => fs.readFileSync(path.join(APP, rel), 'utf8');
const MOD = 'modules/gestion-humana/seleccion/';
const SELLO = 'GH-20261217-sel1212';
const SELLO_VIEJO = 'GH-20261216-sel1210';

const ORIGINAL = {
  js: leer(MOD + 'index.js'),
  vista: leer(MOD + 'index.html'),
  shell: leer('index.html'),
  helper: leer('modules/gestion-humana/shared/kpi-cards.js')
};

/* ── Mutar sin String.replace con $ (trampa del PROMPT.md) ─────────────── */
function mutar(texto, antes, despues) {
  const plano = String(texto).split('\r\n').join('\n');
  const partes = plano.split(antes);
  if (partes.length - 1 !== 1) {
    throw new Error('la mutacion no aplico (se esperaba 1 y hay ' +
      (partes.length - 1) + '): ' + String(antes).slice(0, 70));
  }
  return partes.join(despues);
}

function eolDe(txt) {
  if (!txt) return 'nada';
  const crlf = (txt.match(/\r\n/g) || []).length;
  const lf = (txt.match(/\n/g) || []).length;
  if (crlf === 0) return 'lf';
  if (crlf === lf) return 'crlf';
  return 'mixto';
}

function compila(src) {
  try { new vm.Script(src); return true; } catch (e) { return false; }
}

/* ═══════════════════════════════════════════════════════════════════════
   EL ENTORNO: la vista REAL se ejecuta en un vm (sin DOM, método por método)
   ═══════════════════════════════════════════════════════════════════════ */
function crearEntorno(js) {
  const sandbox = {
    console: { log: function () { }, warn: function () { }, error: function () { } },
    setTimeout: function () { return 0; }, clearTimeout: function () { },
    Intl: Intl, Date: Date, JSON: JSON, Math: Math, Number: Number, String: String,
    Array: Array, Object: Object, Boolean: Boolean, RegExp: RegExp, Error: Error,
    isNaN: isNaN, isFinite: isFinite, parseInt: parseInt, parseFloat: parseFloat
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(ORIGINAL.helper, sandbox, { filename: 'kpi-cards.js' });
  vm.runInContext(js, sandbox, { filename: 'seleccion/index.js' });
  return sandbox;
}

/* ═══════════════════════════════════════════════════════════════════════
   EL FIXTURE (la foto real de Aseplus: Diciembre 9 / 1 / 0 / 8)
   ═══════════════════════════════════════════════════════════════════════ */
function asp(id, periodo, opts) {
  const o = opts || {};
  return {
    id: id,
    nombre: id,
    periodo: periodo,
    fechaInicio: o.fechaInicio || (periodo + '-15'),
    aptoEstado: o.apto || 'contratado',
    procesoCerrado: !!o.cerrado,
    noContinua: !!o.noContinua,
    etapas: {
      pruebas: { estado: o.pruebas || 'pendiente', fecha: null },
      examenes: { estado: o.examenes || 'pendiente', fecha: o.fechaExamen || null }
    }
  };
}

function fixture() {
  return [
    // Diciembre 2026: 5 contratados cerrados CON prueba realizada.
    asp('d1', '2026-12', { cerrado: true, pruebas: 'realizado' }),
    asp('d2', '2026-12', { cerrado: true, pruebas: 'realizado' }),
    asp('d3', '2026-12', { cerrado: true, pruebas: 'realizado' }),
    asp('d4', '2026-12', { cerrado: true, pruebas: 'realizado' }),
    asp('d5', '2026-12', { cerrado: true, pruebas: 'realizado' }),
    // 3 contratados cerrados que NUNCA marcaron la prueba (no cuentan como hechas).
    asp('d6', '2026-12', { cerrado: true, pruebas: 'pendiente' }),
    asp('d7', '2026-12', { cerrado: true, pruebas: 'pendiente' }),
    asp('d8', '2026-12', { cerrado: true, pruebas: 'pendiente' }),
    // El único proceso abierto del mes: prueba pendiente.
    asp('d9', '2026-12', { apto: 'pendiente', cerrado: false, pruebas: 'pendiente' }),
    // Noviembre 2026: un contratado ABIERTO con examen programado 01-12.
    asp('n1', '2026-11', { cerrado: false, pruebas: 'realizado',
      examenes: 'programado', fechaExamen: '2026-12-01' }),
    // Un proceso CERRADO con examen programado: ya no se coordina.
    asp('n2', '2026-11', { cerrado: true, pruebas: 'realizado',
      examenes: 'programado', fechaExamen: '2026-11-20' }),
    // Un "no continúa": fuera del KPI.
    asp('n3', '2026-11', { cerrado: false, noContinua: true, pruebas: 'realizado',
      examenes: 'programado', fechaExamen: '2026-11-10' }),
    // Un no contratado con un examen programado: no es "examen por coordinar".
    asp('n4', '2026-11', { apto: 'pendiente', cerrado: false, pruebas: 'pendiente',
      examenes: 'programado', fechaExamen: '2026-11-05' })
  ];
}

const KPIS_DIC = { aspirantesMes: 9, pruebasPendientes: 1, examenesPorCoordinar: 0, contratados: 8 };
const KPIS_NOV = { aspirantesMes: 4, pruebasPendientes: 1, examenesPorCoordinar: 1, contratados: 2 };

function montar(env, aspirantes, kpis, periodo) {
  const inst = new env.window.SeleccionComponent({}, 'Aseplus', 'Selección y Contratación', 'Selección', function () { });
  inst.aspirantes = aspirantes;
  inst.kpis = kpis;
  inst.periodo = periodo;
  return inst;
}

function buscar(cards, clave) {
  for (let i = 0; i < cards.length; i++) if (cards[i].clave === clave) return cards[i];
  return null;
}

/* ═══════════════════════════════════════════════════════════════════════
   1 · LOS CHIPS DE LOS KPIs
   ═══════════════════════════════════════════════════════════════════════ */
function revisarChips(A, ok) {
  let env;
  try {
    env = crearEntorno(A.js);
  } catch (e) {
    ok('los chips: la vista real carga en el entorno', false, e && e.message ? e.message : String(e));
    return;
  }
  ok('los chips: la vista real carga en el entorno', typeof env.window.SeleccionComponent === 'function', '');

  const datos = fixture();

  // ── Diciembre 2026 (la foto que vio el owner: 9 / 1 / 0 / 8) ───────────
  const dic = montar(env, datos, KPIS_DIC, '2026-12');
  const cardsDic = dic._cardsKpis();
  const pruebasDic = buscar(cardsDic, 'pruebas');
  const examenesDic = buscar(cardsDic, 'examenes');

  ok('diciembre: la card de pruebas vale 1 y su chip dice "5 realizadas"',
    !!pruebasDic && pruebasDic.value === 1 && pruebasDic.chipTexto === '5 realizadas',
    pruebasDic ? ('value=' + pruebasDic.value + ' chip=' + pruebasDic.chipTexto) : 'sin card');
  ok('diciembre: el chip de pruebas ya NO dice "N con pruebas"',
    !!pruebasDic && /con pruebas/i.test(pruebasDic.chipTexto) === false,
    pruebasDic ? pruebasDic.chipTexto : 'sin card');
  ok('diciembre: el chip de pruebas mantiene el tono de alerta (hay 1 pendiente)',
    !!pruebasDic && pruebasDic.chipTone === 'warn',
    pruebasDic ? pruebasDic.chipTone : 'sin card');
  ok('diciembre: la card de exámenes vale 0 y su chip dice "Al día"',
    !!examenesDic && examenesDic.value === 0 && examenesDic.chipTexto === 'Al día',
    examenesDic ? ('value=' + examenesDic.value + ' chip=' + examenesDic.chipTexto) : 'sin card');
  ok('diciembre: el chip de exámenes ya NO enseña el 01-12 de noviembre',
    !!examenesDic && examenesDic.chipTexto.indexOf('01-12') < 0,
    examenesDic ? examenesDic.chipTexto : 'sin card');
  ok('diciembre: el chip de exámenes en 0 queda en verde (tono ok)',
    !!examenesDic && examenesDic.chipTone === 'ok',
    examenesDic ? examenesDic.chipTone : 'sin card');

  // ── Noviembre 2026: el chip de exámenes sigue diciendo 01-12 ───────────
  const nov = montar(env, datos, KPIS_NOV, '2026-11');
  const cardsNov = nov._cardsKpis();
  const pruebasNov = buscar(cardsNov, 'pruebas');
  const examenesNov = buscar(cardsNov, 'examenes');

  ok('noviembre: el chip de exámenes sigue diciendo "01-12" (el examen programado del mes)',
    !!examenesNov && examenesNov.chipTexto === '01-12',
    examenesNov ? examenesNov.chipTexto : 'sin card');
  ok('noviembre: el chip ignora el examen de un proceso cerrado (20-11), un "no continúa" (10-11) y un no contratado (05-11)',
    !!examenesNov && examenesNov.chipTexto === '01-12',
    examenesNov ? examenesNov.chipTexto : 'sin card');
  ok('noviembre: el chip de pruebas cuenta las 2 realizadas (sin el "no continúa")',
    !!pruebasNov && pruebasNov.chipTexto === '2 realizadas',
    pruebasNov ? pruebasNov.chipTexto : 'sin card');

  // ── "Todos los periodos": el chip de exámenes usa toda la empresa ──────
  const todos = montar(env, datos, KPIS_DIC, 'todos');
  const examenesTodos = buscar(todos._cardsKpis(), 'examenes');
  ok('todos: el chip de exámenes también dice "01-12" (el único examen abierto)',
    !!examenesTodos && examenesTodos.chipTexto === '01-12',
    examenesTodos ? examenesTodos.chipTexto : 'sin card');

  // ── Sin pendientes: el chip de pruebas dice "Al día" (no "0 realizadas") ─
  const sinPend = montar(env, datos, { aspirantesMes: 9, pruebasPendientes: 0, examenesPorCoordinar: 0, contratados: 8 }, '2026-12');
  const pruebasSinPend = buscar(sinPend._cardsKpis(), 'pruebas');
  ok('sin pendientes: el chip de pruebas dice "Al día"',
    !!pruebasSinPend && pruebasSinPend.chipTexto === 'Al día' && pruebasSinPend.chipTone === 'ok',
    pruebasSinPend ? ('chip=' + pruebasSinPend.chipTexto + ' tone=' + pruebasSinPend.chipTone) : 'sin card');

  // ── El proceso cerrado con examen programado DENTRO del mismo período ──
  const soloCerrado = [asp('c1', '2026-12', { cerrado: true, pruebas: 'realizado',
    examenes: 'programado', fechaExamen: '2026-12-15' })];
  const cerr = montar(env, soloCerrado, KPIS_DIC, '2026-12');
  ok('mismo período: un proceso cerrado con examen programado no alimenta el chip',
    cerr._chipExamenes() === 'Al día', cerr._chipExamenes());

  const soloNoCont = [asp('nc', '2026-12', { apto: 'pendiente', cerrado: false,
    examenes: 'programado', fechaExamen: '2026-12-15' })];
  ok('mismo período: un no contratado con examen programado no alimenta el chip',
    montar(env, soloNoCont, KPIS_DIC, '2026-12')._chipExamenes() === 'Al día', '');

  const soloNoCont1 = [asp('n1', '2026-12', { cerrado: false, noContinua: true,
    examenes: 'programado', fechaExamen: '2026-12-15' })];
  ok('mismo período: un "no continúa" con examen programado no alimenta el chip',
    montar(env, soloNoCont1, KPIS_DIC, '2026-12')._chipExamenes() === 'Al día', '');

  // ── El período sale de la fila (pestaña) o, si no hay, de la fecha de inicio ──
  const conRespaldo = [asp('r1', '2026-12', { cerrado: true, pruebas: 'realizado',
    fechaInicio: '2026-12-01' })];
  conRespaldo[0].periodo = null;
  const envR = montar(env, conRespaldo, KPIS_DIC, '2026-12');
  ok('período: sin PERIODO en la fila, el mes de la fecha de inicio cuenta en su período',
    envR._pruebasRealizadas() === 1 && envR._chipExamenes() === 'Al día', '');
  envR.periodo = '2026-11';
  ok('período: esa misma fila no entra en el período de noviembre',
    envR._pruebasRealizadas() === 0, '');

  // ── El chip de pruebas salía de una RESTA, no debía quedar ninguna ─────
  ok('código: ya no existe la resta "nAsp - nPruebas" para el chip de pruebas',
    /Math\.max\(\s*0\s*,\s*nAsp\s*-\s*nPruebas\s*\)/.test(A.js) === false &&
    A.js.indexOf("' con pruebas'") < 0, '');
}

/* ═══════════════════════════════════════════════════════════════════════
   2 · LOS SELLOS, EL EOL Y LA INTEGRIDAD
   ═══════════════════════════════════════════════════════════════════════ */
function revisarSellos(A, ok) {
  ok('sellos: los tres activos de la vista comparten el sello de la ronda (' + SELLO + ')',
    A.shell.indexOf('seleccion/index.css?v=' + SELLO) !== -1 &&
    A.shell.indexOf('seleccion/index.js?v=' + SELLO) !== -1 &&
    A.js.indexOf('seleccion/index.html?v=' + SELLO) !== -1, '');
  ok('sellos: el sello viejo (' + SELLO_VIEJO + ') ya no queda en el shell ni en la vista',
    A.shell.indexOf(SELLO_VIEJO) < 0 && A.js.indexOf(SELLO_VIEJO) < 0, '');
  ok('vista: el HTML de la vista no cambió de anatomía (mismo nodo de KPIs y sin card vieja)',
    A.vista.indexOf('class="selg-kpis gh-cards" id="selg-kpis"') !== -1 &&
    A.vista.indexOf('selg-kpi__') < 0, '');
}

function revisarIntegridad(A, ok) {
  const cjk = /[\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF\u0400-\u04FF]/;
  ok('integridad: sin CJK, cirílico ni hangul en la vista y el shell',
    !cjk.test(A.js) && !cjk.test(A.shell), '');
  ok('integridad: el EOL de la vista y del shell es LF puro',
    eolDe(A.js) === 'lf' && eolDe(A.shell) === 'lf',
    eolDe(A.js) + '/' + eolDe(A.shell));
  ok('integridad: la vista compila',
    compila(A.js), '');
}

/* ═══════════════════════════════════════════════════════════════════════
   EL CORREDOR
   ═══════════════════════════════════════════════════════════════════════ */
function correr(A) {
  const checks = [];
  const ok = function (nombre, cond, detalle) {
    checks.push({ n: nombre, c: !!cond, e: detalle === undefined ? '' : String(detalle) });
  };
  try {
    revisarChips(A, ok);
    revisarSellos(A, ok);
    revisarIntegridad(A, ok);
  } catch (e) {
    ok('EXCEPCION', false, e && e.message ? e.message : String(e));
  }
  return { checks: checks, rojos: checks.filter(function (c) { return !c.c; }) };
}

/* ═══════════════════════════════════════════════════════════════════════
   LAS MORDIDAS
   ═══════════════════════════════════════════════════════════════════════ */
function construirMordidas() {
  return [
    {
      nombre: 'el chip de pruebas vuelve a la resta "aspirantes - pendientes"',
      muta: A => {
        A.js = mutar(A.js,
          "chipTexto: nPruebas > 0 ? f(realizadas) + ' realizadas' : 'Al día',",
          "chipTexto: nPruebas > 0 ? f(Math.max(0, nAsp - nPruebas)) + ' con pruebas' : 'Al día',");
      }
    },
    {
      nombre: 'las pruebas realizadas cuentan todos los períodos (no solo el activo)',
      muta: A => {
        A.js = mutar(A.js,
          '      return self._periodoDe(a) === per;',
          '      return true;');
      }
    },
    {
      nombre: 'las pruebas realizadas cuentan un "no continúa"',
      muta: A => {
        A.js = mutar(A.js,
          '      if (a.noContinua) return false;\n',
          '');
      }
    },
    {
      nombre: 'el chip de exámenes ignora el período elegido',
      muta: A => {
        A.js = mutar(A.js,
          "    if (!this.periodo || this.periodo === 'todos') return lista;",
          '    return lista;');
      }
    },
    {
      nombre: 'el chip de exámenes cuenta un proceso cerrado',
      muta: A => {
        A.js = mutar(A.js,
          '      if (a.noContinua || a.procesoCerrado) return;',
          '      if (a.noContinua) return;');
      }
    },
    {
      nombre: 'el chip de exámenes cuenta un "no continúa"',
      muta: A => {
        A.js = mutar(A.js,
          '      if (a.noContinua || a.procesoCerrado) return;',
          '      if (a.procesoCerrado) return;');
      }
    },
    {
      nombre: 'el chip de exámenes cuenta un no contratado',
      muta: A => {
        A.js = mutar(A.js,
          "      if (a.aptoEstado !== 'contratado') return;\n",
          '');
      }
    },
    {
      nombre: 'el chip de exámenes pierde la tilde de "Al día"',
      muta: A => {
        A.js = mutar(A.js,
          "    if (!fechas.length) return 'Al día';",
          "    if (!fechas.length) return 'Al dia';");
      }
    },
    {
      nombre: 'el sello de la vista se queda viejo',
      muta: A => {
        A.shell = mutar(A.shell,
          'seleccion/index.css?v=' + SELLO,
          'seleccion/index.css?v=' + SELLO_VIEJO);
      }
    },
    {
      nombre: 'el JS de la vista se queda con el sello viejo',
      muta: A => {
        A.shell = mutar(A.shell,
          'seleccion/index.js?v=' + SELLO,
          'seleccion/index.js?v=' + SELLO_VIEJO);
      }
    }
  ];
}

/* ═══════════════════════════════════════════════════════════════════════
   MAIN
   ═══════════════════════════════════════════════════════════════════════ */
(function () {
  console.log('=== 📦 1211 · Selección: los chips de los KPIs dicen la verdad y respetan el período ===\n');

  console.log('── 1 · los checks con el código real ────────────────────────────');
  const res = correr(Object.assign({}, ORIGINAL));
  res.checks.forEach(function (c) {
    if (!c.c) console.log('   [FAIL] ' + c.n + (c.e ? '  [' + c.e + ']' : ''));
  });
  const total = res.checks.length;
  const pasan = total - res.rojos.length;
  console.log('   ' + pasan + '/' + total + ' OK');

  if (res.rojos.length) {
    console.log('\n❌ hay checks rojos con el código real.');
    process.exit(1);
  }

  console.log('\n── 2 · las mordidas (el test tiene que caerse) ─────────────────');
  let muerden = 0;
  let vacias = 0;
  const mordidas = construirMordidas();
  for (const m of mordidas) {
    const A = Object.assign({}, ORIGINAL);
    try {
      m.muta(A);
    } catch (e) {
      console.log('   [FALLA] ' + m.nombre + ' → la mutación NO aplicó: ' +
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
      muerden++;
      console.log('   [muerde] ' + m.nombre + ' → ' + r.rojos.length + ' rojos');
    } else {
      console.log('   [NO MUERDE] ' + m.nombre + ' → el test NO se cayó');
    }
  }

  console.log('\n── 3 · el resumen ────────────────────────────────────────────────');
  console.log('   ' + pasan + '/' + total + ' OK | ' + mordidas.length + ' mordidas | ' +
    muerden + ' muerden' + (vacias ? ' | ' + vacias + ' MUDAS' : ''));

  if (vacias || muerden < mordidas.length) {
    console.log('\n❌ hay mordidas que no muerden (o no aplicaron): el test no es de fiar.');
    process.exit(1);
  }
  console.log('\n✅ Los chips de Selección dicen el dato real y respetan el período:');
  console.log('   · Pruebas pendientes: "5 realizadas" (no la resta "8 con pruebas")');
  console.log('   · Exámenes por coordinar: "Al día" en diciembre y "01-12" en noviembre');
})();
