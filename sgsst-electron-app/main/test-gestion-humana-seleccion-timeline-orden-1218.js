// main/test-gestion-humana-seleccion-timeline-orden-1218.js
// 📦1218 · SELECCIÓN: el orden de la línea de tiempo (lo hecho arriba de lo
// agendado, dentro de la misma etapa).
//
// -- Por que este test existe --
// El owner vio en el expediente de "Prueba" (cedula 1236549871) que el
// "Pruebas PROGRAMADO" del 19-12 quedaba ARRIBA de todo, y que el resultado
// de la prueba psicotecnica ("PASA", del 18-12) quedaba por debajo: el plan
// tapaba el hecho. El orden de la linea era solo por fecha, asi que un
// agendado con fecha futura subia por encima de un hecho ya registrado. La
// secuencia que el owner quiere (y que ya se veía bien en la Entrevista:
// REALIZADO arriba, PROGRAMADO abajo) es la misma regla para la etapa
// Pruebas. Este test fija:
//   1. La linea se ordena POR ETAPA y, dentro de la etapa, lo HECHO va
//      arriba de lo AGENDADO.
//   2. La etapa vieja "contacto" cuenta como Entrevista (los eventos viejos
//      no se separan en dos grupos).
//   3. Lo que NO cambia: el grupo de una etapa se queda donde estaba (por su
//      evento mas reciente) y la lista de entrada no se modifica.
//
// -- Por que hay mordidas --
// Las mordidas son mutaciones del codigo real que tienen que hacer caer el
// test; si no muerden, el test no prueba lo que dice.
//
// Uso: node main/test-gestion-humana-seleccion-timeline-orden-1218.js

'use strict';
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const APP = path.join(__dirname, '..');

function leer(rel) {
    return fs.readFileSync(path.join(APP, rel), 'utf8');
}

const ORIGINAL = {
    sel: leer('modules/gestion-humana/seleccion/index.js')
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
// EL CASO REAL DEL OWNER (los 5 eventos de "Prueba", cedula 1236549871)
// ═══════════════════════════════════════════════════════════════════

const CASO = [
    { id: 'ev_a', tipo: 'etapa', etapa: 'pruebas', fecha: '2026-12-19', hora: '07:00', etapasEstado: 'programado', texto: 'programado', createdAt: '2026-12-18T13:07:10.641Z' },
    { id: 'ev_b', tipo: 'prueba_psico', etapa: 'pruebas', fecha: '2026-12-18', etapasEstado: 'realizado', texto: 'Prueba Ancla de Carrera + DISC · PASA', createdAt: '2026-12-18T13:08:17.288Z' },
    { id: 'ev_c', tipo: 'etapa', etapa: 'entrevista', fecha: '2026-12-18', hora: '10:00', etapasEstado: 'realizado', texto: 'realizado', createdAt: '2026-12-18T13:06:45.181Z' },
    { id: 'ev_d', tipo: 'etapa', etapa: 'entrevista', fecha: '2026-12-18', hora: '07:00', etapasEstado: 'programado', texto: 'programado', createdAt: '2026-12-18T13:05:21.091Z' },
    { id: 'ev_e', tipo: 'alta', etapa: null, fecha: '2026-12-18', etapasEstado: null, texto: 'Alta desde la app', createdAt: '2026-12-18T13:05:02.891Z' }
];

// Un caso donde el ancla del grupo importa: la etapa Pruebas tiene un hecho
// viejo (15-12) y un agendado futuro (19-12); la Entrevista tiene un hecho
// del 18-12. El grupo de Pruebas se queda arriba (su evento MAS RECIENTE es
// el del 19-12) y la Entrevista queda abajo.
const ANCLA = [
    { id: 'ev_p', tipo: 'etapa', etapa: 'pruebas', fecha: '2026-12-19', etapasEstado: 'programado', texto: 'programado', createdAt: '2026-12-19T09:00:00.000Z' },
    { id: 'ev_q', tipo: 'etapa', etapa: 'pruebas', fecha: '2026-12-15', etapasEstado: 'realizado', texto: 'realizado', createdAt: '2026-12-15T09:00:00.000Z' },
    { id: 'ev_r', tipo: 'etapa', etapa: 'entrevista', fecha: '2026-12-18', etapasEstado: 'realizado', texto: 'realizado', createdAt: '2026-12-18T09:00:00.000Z' }
];

function ids(lista) {
    return lista.map(function (e) { return e.id; }).join(',');
}

// ═══════════════════════════════════════════════════════════════════
// LA VISTA (jsdom)
// ═══════════════════════════════════════════════════════════════════

function montarVista(A) {
    const dom = new JSDOM('<!doctype html><html><body><div id="raiz"></div></body></html>',
        { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://localhost/' });
    const win = dom.window;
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
        selRegistrarAvance: function () {
            return Promise.resolve({ success: true, data: { advertencias: [] } });
        }
    };
    win.GestionHumanaToast = {
        success: function () { }, error: function () { }, warning: function () { }, info: function () { }
    };
    win.fetch = function () { return Promise.reject(new Error('sin html')); };
    win.eval(A.sel);
    const comp = new win.SeleccionComponent(win.document.getElementById('raiz'),
        'Aseplus', 'Selección y Contratación', 'Selección', function () { });
    return { dom: dom, win: win, comp: comp };
}

// Los titulos de la linea de tiempo, en el orden en que se pintan.
function titulosDeLaLinea(comp, eventos) {
    const a = { etapas: { contratacion: { estado: 'pendiente' } }, procesoCerrado: false };
    const html = comp._timeline(a, eventos);
    const out = [];
    const re = /<div class="selg-tl__item">([\s\S]*?)<\/div>/g;
    let m = re.exec(html);
    while (m) {
        const b = /<b>([\s\S]*?)<\/b>/.exec(m[1]);
        out.push(b ? b[1].split('<span')[0].trim() : '');
        m = re.exec(html);
    }
    return out;
}

// ═══════════════════════════════════════════════════════════════════
// LOS CHECKS
// ═══════════════════════════════════════════════════════════════════

async function correr(A) {
    const checks = [];
    const ok = function (nombre, cond, extra) {
        checks.push({ c: !!cond, n: nombre, e: extra === undefined ? '' : String(extra) });
    };

    const vista = montarVista(A);
    const comp = vista.comp;

    /* ══ 1 · EL ORDEN: lo hecho arriba de lo agendado, dentro de la etapa ══ */
    const orden = comp._ordenarEventosSelg(CASO);
    ok('1) el resultado de la prueba (PASA) queda PRIMERO',
        orden.length > 0 && orden[0].id === 'ev_b', ids(orden));
    ok('2) el "Pruebas PROGRAMADO" queda justo debajo del PASA',
        orden.length > 1 && orden[1].id === 'ev_a', ids(orden));
    ok('3) la Entrevista REALIZADA queda arriba de la PROGRAMADA',
        orden.length > 3 && orden[2].id === 'ev_c' && orden[3].id === 'ev_d', ids(orden));
    ok('4) el ingreso del aspirante queda al final',
        orden.length === 5 && orden[4].id === 'ev_e', ids(orden));
    ok('5) no se pierde ningun evento',
        orden.length === CASO.length, orden.length + ' de ' + CASO.length);

    /* ══ 2 · LA LINEA DE TIEMPO PINTADA ══ */
    const titulos = titulosDeLaLinea(comp, CASO);
    ok('6) la linea pintada arranca con "Prueba psicotecnica"',
        titulos[0] === 'Prueba psicotécnica', JSON.stringify(titulos));
    ok('7) la linea pintada sigue con "Pruebas"',
        titulos[1] === 'Pruebas', JSON.stringify(titulos));
    ok('8) la linea pintada sigue con las dos "Entrevista"',
        titulos[2] === 'Entrevista' && titulos[3] === 'Entrevista', JSON.stringify(titulos));
    ok('9) la linea pintada termina con el ingreso del aspirante',
        titulos[4] === 'Ingreso del aspirante', JSON.stringify(titulos));
    ok('10) la REALIZADA de la entrevista va antes que la PROGRAMADA (badge)',
        comp._timeline({ etapas: { contratacion: { estado: 'pendiente' } }, procesoCerrado: false }, CASO)
            .indexOf('REALIZADO') < comp._timeline({ etapas: { contratacion: { estado: 'pendiente' } }, procesoCerrado: false }, CASO)
            .lastIndexOf('PROGRAMADO'), '');

    /* ══ 3 · la etapa vieja "contacto" es la Entrevista ══ */
    const conContacto = comp._ordenarEventosSelg([
        { id: 'ev_c1', tipo: 'etapa', etapa: 'entrevista', fecha: '2026-12-18', etapasEstado: 'realizado', texto: 'realizado', createdAt: '2026-12-18T10:00:00.000Z' },
        { id: 'ev_c0', tipo: 'etapa', etapa: 'contacto', fecha: '2026-12-19', etapasEstado: 'programado', texto: 'programado', createdAt: '2026-12-19T07:00:00.000Z' }
    ]);
    ok('11) un evento de la etapa vieja "contacto" cuenta como Entrevista',
        conContacto.length === 2 && conContacto[0].id === 'ev_c1' && conContacto[1].id === 'ev_c0',
        ids(conContacto));

    /* ══ 4 · lo que NO cambia ══ */
    ok('12) sin eventos la linea queda vacia',
        comp._ordenarEventosSelg([]).length === 0, '');
    ok('13) un solo evento se devuelve tal cual',
        comp._ordenarEventosSelg([CASO[2]]).length === 1, '');
    const ancla = comp._ordenarEventosSelg(ANCLA);
    ok('14) el grupo de Pruebas se queda ARRIBA del de Entrevista (por su evento mas reciente)',
        ancla.length === 3 && ancla[0].id === 'ev_q' && ancla[1].id === 'ev_p' && ancla[2].id === 'ev_r',
        ids(ancla));
    ok('15) dentro del grupo va el hecho antes que el agendado',
        ancla.length === 3 && ancla[0].id === 'ev_q' && ancla[1].id === 'ev_p', ids(ancla));

    const copia = CASO.slice();
    comp._ordenarEventosSelg(CASO);
    ok('16) la lista de entrada NO se modifica',
        ids(CASO) === ids(copia), ids(CASO));

    return { checks: checks, total: checks.length, rojos: checks.filter(function (c) { return !c.c; }) };
}

// ═══════════════════════════════════════════════════════════════════
// LAS MORDIDAS
// ═══════════════════════════════════════════════════════════════════

const MORDIDAS = [
    {
        nombre: 'la linea vuelve al orden por fecha (el agendado tapa el hecho)',
        muta: function (A) {
            A.sel = mutar(A.sel,
                '    var items = this._ordenarEventosSelg(eventos || []);',
                '    var items = (eventos || []).slice().sort(function (x, y) {\n' +
                '      if (x.fecha === y.fecha) return String(y.createdAt).localeCompare(String(x.createdAt));\n' +
                '      return String(y.fecha).localeCompare(String(x.fecha));\n' +
                '    });');
        }
    },
    {
        nombre: 'dentro de la etapa el agendado va arriba del hecho',
        muta: function (A) {
            A.sel = mutar(A.sel,
                '    var RANK = { realizado: 0, en_curso: 1, programado: 2, pendiente: 3 };',
                '    var RANK = { programado: 0, realizado: 1, en_curso: 2, pendiente: 3 };');
        }
    },
    {
        nombre: 'la etapa vieja "contacto" no cuenta como Entrevista',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "      if (ev.etapa === 'contacto') return 'etapa:entrevista';",
                '      if (false) return \'etapa:entrevista\';');
        }
    },
    {
        nombre: 'el grupo se ancla en el evento mas viejo',
        muta: function (A) {
            A.sel = mutar(A.sel,
                '        ancla: porFecha_[0]',
                '        ancla: porFecha_[porFecha_.length - 1]');
        }
    },
    {
        nombre: 'la linea no ordena nada',
        muta: function (A) {
            A.sel = mutar(A.sel,
                '    return salida;',
                '    return (eventos || []).slice();');
        }
    }
];

// ═══════════════════════════════════════════════════════════════════
// EL CORREDOR
// ═══════════════════════════════════════════════════════════════════

(async function () {
    console.log('── 1 · los checks ─────────────────────────────────────────────────');
    const res = await correr(ORIGINAL);
    res.checks.forEach(function (c) {
        console.log((c.c ? '   OK  ' : '   ROJO') + ' ' + c.n + (c.e ? '  [' + c.e + ']' : ''));
    });
    console.log('   ' + (res.total - res.rojos.length) + '/' + res.total + ' checks OK');

    console.log('\n── 2 · las mordidas (el test tiene que caerse) ─────────────────');
    let mudas = 0;
    let vacias = 0;
    for (const m of MORDIDAS) {
        const A = { sel: ORIGINAL.sel };
        try {
            m.muta(A);
        } catch (e) {
            console.log('   [MALA MUTACION] ' + m.nombre + ' → ' + e.message);
            vacias++;
            continue;
        }
        const r = await correr(A);
        const rojos = r.rojos.length;
        if (rojos > 0) {
            console.log('   OK  ' + m.nombre + '  →  ' + rojos + ' check(s) rojo(s)');
            mudas++;
        } else {
            console.log('   [FALLA] ' + m.nombre + ' → el test NO se cayo: la mordida no muerde');
            vacias++;
        }
    }

    console.log('\n── 3 · el resumen ────────────────────────────────────────────────');
    console.log('   ' + (res.total - res.rojos.length) + '/' + res.total + ' checks | ' +
        MORDIDAS.length + ' mordidas | ' + mudas + ' muerden | ' + vacias + ' vacias');
    if (vacias > 0) {
        console.log('\n❌ hay mordidas que no muerden: el test no esta probando lo que dice');
        process.exit(1);
    }
    if (res.rojos.length > 0) {
        console.log('\n❌ hay checks en rojo');
        process.exit(1);
    }
    console.log('\n✅ La linea de tiempo se lee en la secuencia del proceso: lo hecho arriba de lo agendado.');
})();
