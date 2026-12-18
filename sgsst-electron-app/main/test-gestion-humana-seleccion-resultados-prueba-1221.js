// main/test-gestion-humana-seleccion-resultados-prueba-1221.js
// 📦1221 · SELECCIÓN: la prueba psicotécnica se CONSULTA en un modal.
//
// -- Por que este test existe --
// El owner (18-dic-2026) pidió que los datos de la prueba psicotécnica NO
// estuvieran siempre visibles arriba de la línea de tiempo, y que en su lugar
// hubiera un botón al lado del estado (PASA / NO PASA) que abriera un modal
// con la misma información. Este test fija:
//   1. La tarjeta del expediente es UNA LÍNEA: el veredicto y el botón, y el
//      detalle (el DISC, las anclas, el "por qué") NO está a la vista.
//   2. El botón "Ver resultados" abre un modal con ese detalle.
//   3. El modal se cierra.
//   4. Sin prueba registrada no hay botón (no hay nada que consultar).
//
// -- Por que hay mordidas --
// Las mordidas son mutaciones del codigo real que tienen que hacer caer el
// test; si no muerden, el test no prueba lo que dice.
//
// Uso: node main/test-gestion-humana-seleccion-resultados-prueba-1221.js

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { JSDOM } = require('jsdom');

const APP = path.join(__dirname, '..');

function leer(rel) {
    return fs.readFileSync(path.join(APP, rel), 'utf8');
}

const ORIGINAL = {
    sel: leer('modules/gestion-humana/seleccion/index.js'),
    selCss: leer('modules/gestion-humana/seleccion/index.css')
};

// Mutar sin String.replace con $ (trampa del PROMPT.md). Normaliza a LF.
function mutar(texto, antes, despues) {
    const plano = String(texto).split('\r\n').join('\n');
    const partes = plano.split(antes);
    if (partes.length !== 2) {
        throw new Error('la mutacion no aplico (no estaba o estaba mas de una vez): ' +
            String(antes).slice(0, 80));
    }
    return partes.join(despues);
}

// ═══════════════════════════════════════════════════════════════════
// LOS DATOS DE PRUEBA (un informe psicotecnico de verdad)
// ═══════════════════════════════════════════════════════════════════

const PRUEBA = {
    veredicto: 'pasa',
    veredictoOrigen: 'perfil',
    proveedor: 'Ancla de Carrera + DISC',
    fecha: '2026-12-18',
    perfil: 'laboral',
    dominantes: 'S, C',
    patron: 'Perfeccionista',
    experiencia: '6 años',
    fase: 'Aspiracion',
    disc: { d: 10, i: 95, s: 90, c: 93 },
    anclas: [
        { nombre: 'Seriedad', puntaje: 95, nivel: 'Muy alto' },
        { nombre: 'Cumplimiento', puntaje: 93, nivel: 'Muy alto' }
    ],
    anclasInforme: [{}, {}, {}],
    motivo: 'Cumple el perfil de aceptacion (4 de 4 criterios).',
    decididoPor: 'Administrador K+AIR',
    decididoEn: '2026-12-18T10:00:00.000Z',
    evaluacion: { perfilVersion: 3, criterios: [{ ok: true }, { ok: true }, { ok: true }, { ok: true }] }
};

const CANDIDATO = {
    id: 'sel_1', nombre: 'NOMBRE FICTICIO DE PRUEBA', cedula: '1000000000',
    cargo: 'MESERO', aptoEstado: 'apto', aptoPuntaje: null,
    etapas: {
        memo: { estado: 'realizado', fecha: '2026-12-01', resultado: null, nota: null },
        entrevista: { estado: 'realizado', fecha: '2026-12-02', resultado: null, nota: null },
        pruebas: { estado: 'realizado', fecha: '2026-12-10', resultado: 'PASA', nota: null },
        apto: { estado: 'realizado', fecha: '2026-12-11', resultado: 'PASA', nota: null },
        examenes: { estado: 'pendiente', fecha: null, resultado: null, nota: null },
        contratacion: { estado: 'pendiente', fecha: null, resultado: null, nota: null }
    },
    etapaActual: 'pruebas', procesoCerrado: false, noContinua: false,
    pruebaPsico: PRUEBA
};

// 📦1223 · El boton va DENTRO de la linea de tiempo: la linea de la
// prueba psicotecnica es la que lo lleva.
const EVENTO_PSICO = {
    id: 'ev_1', tipo: 'prueba_psico', etapa: null, fecha: '2026-12-18',
    texto: 'Prueba Ancla de Carrera + DISC · PASA · Cumple el perfil de aceptacion (4 de 4 criterios).',
    etapasEstado: null, fuente: 'app'
};

// ═══════════════════════════════════════════════════════════════════
// LA VISTA (jsdom)
// ═══════════════════════════════════════════════════════════════════

function montarVista(A) {
    const dom = new JSDOM('<!doctype html><html><body><div id="raiz"></div></body></html>',
        { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://localhost/' });
    const win = dom.window;
    const llamadas = { avance: [], errores: [], ok: [] };
    win.electronAPI = {
        selGetSeguimiento: function () {
            return Promise.resolve({
                success: true,
                data: {
                    aspirantes: [], bajas: [], eventos: [], periodos: [], periodoActivo: 'todos',
                    kpis: { aspirantesMes: 0, pruebasPendientes: 0, examenesPorCoordinar: 0, contratados: 0 },
                    eventosResumen: { proximos7dias: 0, vencidos: 0 }, motivosBaja: [],
                    perfilesDisc: [], nivelesAncla: [], veredictosPrueba: []
                }
            });
        },
        selRegistrarAvance: function (p) {
            llamadas.avance.push(p);
            return Promise.resolve({ success: true, data: { advertencias: [], aptoAutomatico: null } });
        }
    };
    win.GestionHumanaToast = {
        success: function (m) { llamadas.ok.push(String(m)); },
        error: function (m) { llamadas.errores.push(String(m)); },
        warning: function () { }, info: function () { }
    };
    win.fetch = function () { return Promise.reject(new Error('sin html')); };
    win.eval(A.sel);
    const comp = new win.SeleccionComponent(win.document.getElementById('raiz'),
        'Aseplus', 'Selección y Contratación', 'Selección', function () { });
    return { dom: dom, win: win, comp: comp, llamadas: llamadas };
}

// ═══════════════════════════════════════════════════════════════════
// LOS CHECKS
// ═══════════════════════════════════════════════════════════════════

async function correr(A) {
    const checks = [];
    const ok = function (nombre, cond, extra) {
        checks.push({ c: !!cond, n: nombre, e: extra === undefined ? '' : String(extra) });
    };

    /* ══ 1 · EL CÓDIGO REAL ══ */
    ok('1) la vista tiene el boton de resultados',
        A.sel.indexOf('data-selg-accion="resultados-prueba"') >= 0 &&
        A.sel.indexOf('Ver resultados') >= 0, '');
    ok('2) la vista tiene el modal del resultado',
        A.sel.indexOf('_modalResultadosPrueba') >= 0 &&
        A.sel.indexOf('selg-rp-titulo') >= 0, '');
    // 📦1223 · La tarjeta compacta se fue: el boton va en la linea.
    ok('3) el CSS tiene el boton de la linea y el detalle del modal',
        A.selCss.indexOf('.selg-tl__acciones') >= 0 &&
        A.selCss.indexOf('.selg-psico--detalle') >= 0 &&
        A.selCss.indexOf('.selg-psico--compacta') < 0, '');

    /* ══ 2 · EL BOTON EN LA LÍNEA DE TIEMPO ══ */
    const vista = montarVista(A);
    const comp = vista.comp;
    const doc = vista.win.document;
    comp.aspirantes = [JSON.parse(JSON.stringify(CANDIDATO))];
    comp._eventos = [];
    comp._renderExpediente(comp.aspirantes[0], [EVENTO_PSICO]);

    const linea = doc.querySelector('#selg-exp .selg-tl');
    const boton = doc.querySelector('#selg-exp [data-selg-accion="resultados-prueba"]');
    ok('4) el expediente NO tiene la tarjeta de la prueba arriba',
        !doc.querySelector('#selg-exp .selg-psico--compacta') &&
        !doc.querySelector('#selg-exp .selg-psico--vacia'), '');
    ok('5) el boton de resultados esta DENTRO de la linea de tiempo',
        !!boton && !!linea && linea.contains(boton),
        boton ? (linea && linea.contains(boton) ? 'en la linea' : 'fuera de la linea') : 'sin boton');
    ok('6) el boton dice "Ver resultados"',
        !!boton && String(boton.textContent).indexOf('Ver resultados') >= 0,
        boton ? String(boton.textContent) : 'sin boton');
    ok('7) la linea NO muestra el detalle (ni el DISC ni el "por que")',
        !!linea && !linea.querySelector('.selg-psico__disc') &&
        String(linea.textContent).indexOf('Por qué') < 0 &&
        String(linea.textContent).indexOf('Decidido por') < 0,
        linea ? String(linea.textContent).slice(0, 160) : 'sin linea');

    /* ══ 3 · EL MODAL ══ */
    if (boton) boton.click();
    const modal = doc.querySelector('#selg-backdrop');
    ok('8) el boton abre el modal',
        !!modal, modal ? 'modal' : 'sin modal');
    const cuerpo = modal ? modal.querySelector('.ct-modal__body') : null;
    const textoModal = cuerpo ? String(cuerpo.textContent) : '';
    ok('9) el modal tiene el titulo del resultado',
        !!modal && String(modal.textContent).indexOf('Resultado de la prueba psicotécnica') >= 0,
        modal ? String(modal.textContent).slice(0, 140) : 'sin modal');
    ok('10) el modal muestra las cuatro dimensiones del DISC',
        !!cuerpo && cuerpo.querySelectorAll('.selg-psico__bar').length === 4,
        cuerpo ? String(cuerpo.querySelectorAll('.selg-psico__bar').length) : 'sin cuerpo');
    ok('11) el modal muestra los puntajes del DISC',
        textoModal.indexOf('95') >= 0 && textoModal.indexOf('93') >= 0,
        textoModal.slice(0, 200));
    ok('12) el modal muestra las anclas',
        textoModal.indexOf('Seriedad') >= 0 && textoModal.indexOf('Cumplimiento') >= 0,
        textoModal.slice(0, 200));
    ok('13) el modal muestra el "por que"',
        textoModal.indexOf('Por qué') >= 0 &&
        textoModal.indexOf('Cumple el perfil de aceptacion') >= 0,
        textoModal.slice(0, 240));
    ok('14) el modal muestra quien decidio',
        textoModal.indexOf('Decidido por') >= 0,
        textoModal.slice(0, 240));

    // Cerrar.
    const cerrar = modal ? modal.querySelector('.ct-modal__close') : null;
    if (cerrar) cerrar.click();
    ok('15) el modal se cierra',
        !doc.querySelector('#selg-backdrop'),
        doc.querySelector('#selg-backdrop') ? 'sigue abierto' : 'cerrado');

    /* ══ 4 · SIN PRUEBA REGISTRADA ══ */
    const sinPrueba = JSON.parse(JSON.stringify(CANDIDATO));
    sinPrueba.pruebaPsico = null;
    comp.aspirantes = [sinPrueba];
    comp._renderExpediente(sinPrueba, [EVENTO_PSICO]);
    ok('16) sin prueba NO hay tarjeta de la prueba arriba',
        !doc.querySelector('#selg-exp .selg-psico'), '');
    ok('17) sin prueba NO hay boton (no hay nada que consultar)',
        !doc.querySelector('#selg-exp [data-selg-accion="resultados-prueba"]'), '');

    return { checks: checks, total: checks.length, rojos: checks.filter(function (c) { return !c.c; }) };
}

// ═══════════════════════════════════════════════════════════════════
// LAS MORDIDAS
// ═══════════════════════════════════════════════════════════════════

// 📦1221 · El ancla de la mordida "el modal no se cierra": la cola del
// modal de la PRUEBA (la unica que llama a _detallePrueba). La cola del
// modal del EXAMEN es igual, asi que sin este trozo el ancla aparece dos
// veces y la mordida queda muda.
function colaModal(cierre) {
  return [
    '          this._detallePrueba(a) +',
    "        '</div>' +",
    "      '</div>' +",
    "    '</div>';",
    "    var wrap = document.createElement('div');",
    '    wrap.innerHTML = html;',
    '    var backdrop = wrap.firstChild;',
    '    document.body.appendChild(backdrop);',
    '    var cerrar = function () { if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop); };',
    "    backdrop.querySelector('.ct-modal__close').onclick = " + cierre + ";"
  ].join('\n');
}

const MORDIDAS = [
    {
        nombre: 'el boton de resultados desaparece de la linea de tiempo',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "        acciones = '<span class=\"selg-tl__acciones\">' +\n" +
                "          '<button type=\"button\" class=\"selg-btn selg-btn--ghost selg-btn--sm\" ' +\n" +
                "            'data-selg-accion=\"resultados-prueba\" data-id=\"' + self._escHtml(a.id) + '\">' +\n" +
                "            'Ver resultados</button>' +\n" +
                "        '</span>';\n",
                '');
        }
    },
    {
        nombre: 'el detalle de la prueba vuelve a la linea de tiempo',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "      var acciones = '';\n",
                "      var acciones = self._detallePrueba(a);\n");
        }
    },
    {
        nombre: 'el modal no muestra el DISC',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "      barras +",
                "      '' +");
        }
    },
    {
        nombre: 'el modal no muestra el "por que"',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "      '<p class=\"selg-psico__motivo\"><b>Por qué:</b> ' + this._escHtml(p.motivo || '—') + '</p>' +",
                "");
        }
    },
    {
        nombre: 'el boton no abre el modal',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "        else if (acc === 'resultados-prueba') self._modalResultadosPrueba(id);",
                "        else if (acc === 'resultados-prueba-nada') self._modalResultadosPrueba(id);");
        }
    },
    {
        nombre: 'el modal no se cierra',
        muta: function (A) {
            A.sel = mutar(A.sel, colaModal('cerrar'), colaModal('function () { }'));
        }
    },
    {
        nombre: 'el modal no muestra las anclas',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "      anclas +",
                "      '' +");
        }
    }
];

// ═══════════════════════════════════════════════════════════════════
// EL CORREDOR
// ═══════════════════════════════════════════════════════════════════

async function correrMordidas() {
    const mordidas = [];
    for (const m of MORDIDAS) {
        const A = {
            sel: ORIGINAL.sel,
            selCss: ORIGINAL.selCss
        };
        let r = null;
        let error = '';
        try {
            m.muta(A);
            r = await correr(A);
        } catch (e) {
            error = e.message;
        }
        const rojos = r ? r.rojos.length : 0;
        const muerde = rojos > 0;
        mordidas.push({
            nombre: m.nombre,
            ok: muerde,
            detalle: muerde ? (rojos + ' checks rojos') : (error || 'el test NO se cae')
        });
        console.log('   [' + (muerde ? 'OK  ' : 'MUERTA') + '] ' + m.nombre + ' -> ' +
            (muerde ? (rojos + ' checks rojos') : (error || 'el test NO se cae')));
    }
    return mordidas;
}

(async function () {
    console.log('═══ 📦1221 · Selección: la prueba psicotécnica se consulta en un modal ═══');
    console.log('');
    console.log('── 1 · los checks con el codigo real ─────────────────────────────');
    const r = await correr(ORIGINAL);
    r.checks.forEach(function (c) {
        console.log((c.c ? '   OK   ' : '   FALLA') + ' ' + c.n + (c.c ? '' : ' -> ' + c.e));
    });
    console.log('');
    console.log('── 2 · las mordidas (el test tiene que caerse) ─────────────────');
    const mordidas = await correrMordidas();
    console.log('');
    console.log('── 3 · el resumen ────────────────────────────────────────────────');
    const morden = mordidas.filter(function (m) { return m.ok; }).length;
    const vacias = mordidas.filter(function (m) { return !m.ok; }).length;
    console.log('   ' + (r.total - r.rojos.length) + '/' + r.total + ' checks | ' + mordidas.length + ' mordidas | ' +
        morden + ' muerden | ' + vacias + ' vacias');
    if (r.rojos.length) {
        console.log('');
        console.log('   LOS CHECKS ROJOS:');
        r.rojos.forEach(function (c) { console.log('   - ' + c.n + ' -> ' + c.e); });
    }
    if (r.rojos.length === 0 && vacias === 0) {
        console.log('');
        console.log('✅ La prueba psicotécnica ya no está siempre a la vista:');
        console.log('   · la tarjeta del expediente es UNA LÍNEA (veredicto + botón)');
        console.log('   · el botón "Ver resultados" abre un modal con el detalle');
        console.log('   · el modal muestra el DISC, las anclas, el "por qué" y la firma');
        console.log('   · sin prueba registrada no hay botón: no hay nada que consultar');
    }
    process.exit(r.rojos.length || vacias ? 1 : 0);
})();
