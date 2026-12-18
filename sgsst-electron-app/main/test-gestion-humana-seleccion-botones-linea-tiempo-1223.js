// main/test-gestion-humana-seleccion-botones-linea-tiempo-1223.js
// 📦1223 · SELECCIÓN: los botones van DENTRO de la línea de tiempo.
//
// -- Por que este test existe --
// El owner (18-dic-2026) corrigió la 📦1221 y la 📦1222 con una imagen: los
// botones NO van en tarjetas arriba del expediente, van en la línea de la
// línea de tiempo que les corresponde:
//   · "Ver resultados"  -> la línea "Prueba psicotécnica"
//   · "Ver información" -> la línea del examen REALIZADO (no la PROGRAMADA)
// y las dos tarjetas de arriba (la de la prueba y la del "EXAMEN LEÍDO")
// desaparecen. Este test fija:
//   1. Arriba del expediente NO hay tarjetas: el boton va en la línea.
//   2. El botón de resultados está en la línea de la prueba psicotécnica.
//   3. El botón de información está en la línea del examen REALIZADO, una
//      sola vez, y NO en la del examen PROGRAMADO.
//   4. Los dos botones siguen abriendo su modal.
//
// -- Por que hay mordidas --
// Las mordidas son mutaciones del codigo real que tienen que hacer caer el
// test; si no muerden, el test no prueba lo que dice.
//
// Uso: node main/test-gestion-humana-seleccion-botones-linea-tiempo-1223.js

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
// LOS DATOS DE PRUEBA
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

const EVIDENCIA = {
    tipo: 'certificado', archivo: 'concepto-medico.pdf', cedula: '1000000000',
    nombre: 'NOMBRE FICTICIO DE PRUEBA', cargo: 'MESERO', fecha: '2026-11-24',
    concepto: 'APTO', tipoEvaluacion: 'Preingreso', ips: 'COMFAMILIAR ATLANTICO',
    empleado: 'ASEPLUS CARIBE S.A.S', empresaUsuaria: '',
    recomendaciones: 'PROMOVER HÁBITOS DE VIDA SALUDABLES.',
    restricciones: 'NO TRABAJAR EN ALTURAS SOBRE 2 METROS',
    examenes: 'VISIOMETRIA, AUDIOMETRIA',
    sve: 'EPS PARA CORRECCIÓN VISUAL PARA LABORAL',
    conceptoAltura: 'NINGUNO', espaciosConfinados: 'NINGUNO', manipulacionAlimento: 'NINGUNO',
    motivoRestriccion: 'NINGUNO', leidoEn: '2026-12-18T10:00:00.000Z'
};

function candidatoCon(pruebaPsico, examenMedico) {
    return {
        id: 'sel_1', nombre: 'NOMBRE FICTICIO DE PRUEBA', cedula: '1000000000',
        cargo: 'MESERO', aptoEstado: 'apto', aptoPuntaje: null,
        etapas: {
            memo: { estado: 'realizado', fecha: '2026-12-01', resultado: null, nota: null },
            entrevista: { estado: 'realizado', fecha: '2026-12-02', resultado: null, nota: null },
            pruebas: { estado: 'realizado', fecha: '2026-12-10', resultado: 'PASA', nota: null },
            apto: { estado: 'realizado', fecha: '2026-12-11', resultado: 'PASA', nota: null },
            examenes: {
                estado: examenMedico ? 'realizado' : 'pendiente',
                fecha: examenMedico ? '2026-12-18' : null,
                resultado: examenMedico ? 'APTO' : null, nota: null,
                examenMedico: examenMedico || null
            },
            contratacion: { estado: 'pendiente', fecha: null, resultado: null, nota: null }
        },
        etapaActual: examenMedico ? 'contratacion' : 'pruebas',
        procesoCerrado: false, noContinua: false,
        pruebaPsico: pruebaPsico
    };
}

// Los eventos: la prueba psicotecnica y el examen (hecho y agendado).
const EVENTOS = [
    {
        id: 'ev_1', tipo: 'prueba_psico', etapa: null, fecha: '2026-12-18',
        texto: 'Prueba Ancla de Carrera + DISC · PASA · Cumple el perfil de aceptacion (4 de 4 criterios).',
        etapasEstado: null, fuente: 'app'
    },
    {
        id: 'ev_2', tipo: 'etapa', etapa: 'examenes', fecha: '2026-12-20',
        texto: 'APTO', etapasEstado: 'realizado', fuente: 'app'
    },
    {
        id: 'ev_3', tipo: 'etapa', etapa: 'examenes', fecha: '2026-12-20',
        texto: 'Examen agendado', etapasEstado: 'programado', fuente: 'app'
    }
];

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

// La línea de la línea de tiempo que se busca (por título y, si se pide, por badge).
function lineaDe(doc, titulo, badge) {
    const items = Array.prototype.slice.call(doc.querySelectorAll('#selg-exp .selg-tl__item'));
    for (const it of items) {
        const b = it.querySelector('.selg-tl__body b');
        if (!b || String(b.textContent).indexOf(titulo) < 0) continue;
        if (badge) {
            const bg = it.querySelector('.selg-badge');
            if (!bg || String(bg.textContent).indexOf(badge) < 0) continue;
        }
        return it;
    }
    return null;
}

// ═══════════════════════════════════════════════════════════════════
// LOS CHECKS
// ═══════════════════════════════════════════════════════════════════

async function correr(A) {
    const checks = [];
    const ok = function (nombre, cond, extra) {
        checks.push({ c: !!cond, n: nombre, e: extra === undefined ? '' : String(extra) });
    };

    /* ══ 1 · EL CÓDIGO REAL: las tarjetas de arriba se fueron ══ */
    ok('1) la vista ya no tiene la tarjeta de la prueba',
        A.sel.indexOf('_tarjetaPrueba') < 0 &&
        A.sel.indexOf('selg-psico--compacta') < 0 &&
        A.sel.indexOf('selg-psico--vacia') < 0, '');
    ok('2) la vista ya no tiene la linea del EXAMEN LEIDO',
        A.sel.indexOf('_lineaExamenMedico') < 0 &&
        A.sel.indexOf('selg-exmed-line') < 0 &&
        A.sel.indexOf('EXAMEN LEÍDO') < 0, '');
    ok('3) el CSS tiene el boton de la linea y NO las tarjetas que se fueron',
        A.selCss.indexOf('.selg-tl__acciones') >= 0 &&
        A.selCss.indexOf('.selg-psico--compacta') < 0 &&
        A.selCss.indexOf('.selg-exmed-line') < 0, '');

    /* ══ 2 · EL EXPEDIENTE: LOS BOTONES EN SU LÍNEA ══ */
    const vista = montarVista(A);
    const comp = vista.comp;
    const doc = vista.win.document;
    comp.aspirantes = [candidatoCon(PRUEBA, EVIDENCIA)];
    comp._eventos = [];
    comp._renderExpediente(comp.aspirantes[0], EVENTOS);

    ok('4) arriba del expediente NO hay tarjeta de la prueba',
        !doc.querySelector('#selg-exp .selg-psico--compacta') &&
        !doc.querySelector('#selg-exp .selg-psico--vacia'), '');
    ok('5) arriba del expediente NO hay linea del EXAMEN LEIDO',
        !doc.querySelector('#selg-exp .selg-exmed-line') &&
        String(doc.querySelector('#selg-exp').textContent).indexOf('EXAMEN LEÍDO') < 0, '');

    const lineaPsico = lineaDe(doc, 'Prueba psicotécnica');
    const botonPsico = lineaPsico
        ? lineaPsico.querySelector('[data-selg-accion="resultados-prueba"]')
        : null;
    ok('6) el boton de resultados esta EN la linea de la prueba psicotecnica',
        !!lineaPsico && !!botonPsico &&
        String(botonPsico.textContent).indexOf('Ver resultados') >= 0,
        botonPsico ? String(botonPsico.textContent) : 'sin boton');
    ok('7) el boton de resultados abre el modal con el detalle',
        (function () {
            if (!botonPsico) return false;
            botonPsico.click();
            const m = doc.querySelector('#selg-backdrop');
            const okModal = !!m && m.querySelectorAll('.selg-psico__bar').length === 4;
            const cerrar = m ? m.querySelector('.ct-modal__close') : null;
            if (cerrar) cerrar.click();
            return okModal;
        })(), '');

    const lineaExamen = lineaDe(doc, 'Exámenes médicos ocupacionales', 'REALIZADO');
    const botonExamen = lineaExamen
        ? lineaExamen.querySelector('[data-selg-accion="examen-medico"]')
        : null;
    ok('8) el boton de informacion esta EN la linea del examen REALIZADO',
        !!lineaExamen && !!botonExamen &&
        String(botonExamen.textContent).indexOf('Ver información') >= 0,
        botonExamen ? String(botonExamen.textContent) : 'sin boton');
    ok('9) el boton de informacion abre el modal con la informacion del documento',
        (function () {
            if (!botonExamen) return false;
            botonExamen.click();
            const m = doc.querySelector('#selg-backdrop');
            const texto = m ? String(m.textContent) : '';
            const cerrar = m ? m.querySelector('.ct-modal__close') : null;
            if (cerrar) cerrar.click();
            return texto.indexOf('PROMOVER HÁBITOS DE VIDA SALUDABLES') >= 0 &&
                texto.indexOf('NO TRABAJAR EN ALTURAS') >= 0;
        })(), '');

    const lineaProgramada = lineaDe(doc, 'Exámenes médicos ocupacionales', 'PROGRAMADO');
    ok('10) el boton NO esta en la linea del examen PROGRAMADO',
        !!lineaProgramada &&
        !lineaProgramada.querySelector('[data-selg-accion="examen-medico"]'), '');
    const todos = doc.querySelectorAll('#selg-exp [data-selg-accion="examen-medico"]');
    ok('11) el boton del examen aparece UNA sola vez',
        todos.length === 1, 'botones: ' + todos.length);

    /* ══ 3 · SIN EL DATO NO HAY BOTÓN ══ */
    comp.aspirantes = [candidatoCon(null, EVIDENCIA)];
    comp._renderExpediente(comp.aspirantes[0], EVENTOS);
    ok('12) sin prueba registrada NO hay boton de resultados',
        !doc.querySelector('#selg-exp [data-selg-accion="resultados-prueba"]'), '');

    comp.aspirantes = [candidatoCon(PRUEBA, null)];
    comp._renderExpediente(comp.aspirantes[0], EVENTOS);
    ok('13) sin examen leido NO hay boton de informacion',
        !doc.querySelector('#selg-exp [data-selg-accion="examen-medico"]'), '');

    return { checks: checks, total: checks.length, rojos: checks.filter(function (c) { return !c.c; }) };
}

// ═══════════════════════════════════════════════════════════════════
// LAS MORDIDAS
// ═══════════════════════════════════════════════════════════════════

const MORDIDAS = [
    {
        nombre: 'la tarjeta vuelve a aparecer arriba del expediente',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "          '<div class=\"selg-tl\">' + this._timeline(a, eventos) + '</div>' +\n",
                "          '<div class=\"selg-psico selg-psico--compacta\">arriba</div>' +\n" +
                "          '<div class=\"selg-tl\">' + this._timeline(a, eventos) + '</div>' +\n");
        }
    },
    {
        nombre: 'el boton del examen se repite en todas las lineas de examen',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "      } else if (ev.etapa === 'examenes' && !botonExamenPuesto && estadoEvento === 'realizado') {\n",
                "      } else if (ev.etapa === 'examenes') {\n");
        }
    },
    {
        nombre: 'el boton del examen va en la linea PROGRAMADA',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "&& !botonExamenPuesto && estadoEvento === 'realizado') {",
                "&& !botonExamenPuesto && estadoEvento === 'programado') {");
        }
    },
    {
        nombre: 'el boton de resultados sale de la linea de tiempo',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "          '</b>' + acciones + (texto ? '<span>' + self._escHtml(texto) + '</span>' : '') + '</div>' +\n",
                "          '</b>' + (texto ? '<span>' + self._escHtml(texto) + '</span>' : '') + '</div>' +\n");
        }
    },
    {
        nombre: 'el boton no abre su modal',
        muta: function (A) {
            A.sel = mutar(A.sel,
                "        else if (acc === 'examen-medico') self._modalExamenMedico(id);",
                "        else if (acc === 'examen-medico-nada') self._modalExamenMedico(id);");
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
    console.log('═══ 📦1223 · Selección: los botones van en la línea de tiempo ═══');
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
        console.log('✅ Los botones están DENTRO de la línea de tiempo:');
        console.log('   · no hay tarjetas arriba del expediente');
        console.log('   · "Ver resultados" está en la línea de la prueba psicotécnica');
        console.log('   · "Ver información" está en la línea del examen REALIZADO (una sola vez)');
        console.log('   · los dos botones siguen abriendo su modal');
    }
    process.exit(r.rojos.length || vacias ? 1 : 0);
})();
