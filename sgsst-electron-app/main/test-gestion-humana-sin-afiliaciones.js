// test-gestion-humana-sin-afiliaciones.js
// 📦1133 · Gestión Humana: la sección de Afiliaciones se ELIMINA del módulo.
//
// -- Por que este test existe --
// La ronda del 30-nov-2026 (📦1133) retiró la vista "Afiliaciones" del módulo de
// Gestión Humana, por decisión del owner: el dato de seguridad social (EPS,
// Pensión, ARL y Caja) ya se ve y se edita en la pestaña "Afiliaciones" de la
// ficha del trabajador (Base de Personal), así que la vista transversal estaba
// duplicada y estorbaba.
//
// Lo que este test fija:
//
//   1. LA SECCIÓN NO EXISTE: ni en el nav, ni en los títulos, ni en el switch de
//      vistas, ni en el grid de áreas del home. Y sus archivos no existen.
//   2. EL CONTEO DE VISTAS es dinámico (CARDS.length): si mañana vuelve una
//      vista, el número tiene que cambiar solo (no es un texto fijo).
//   3. LO QUE NO SE PIERDE: los 4 CERTIFICADOS en PDF (EPS/Pensión/ARL/Caja)
//      quedan en la ficha del trabajador, con los MISMOS 4 canales y la misma
//      tabla que usaba la vista.
//   4. LO QUE NO SE TOCA: el puente, la tabla gh_documentos_afiliaciones, el
//      preload y Carpetas siguen intactos. Y Carpetas NO lee datos de afiliación.
//
// -- Por que hay mordidas --
// Un test que solo dice "no está" no prueba nada: alcanza con que alguien
// escriba la palabra en un comentario. Las mordidas son mutaciones del código
// real que DEBEN hacer caer este test. Si una mordida no muerde, el test no
// está probando lo que dice.
//
// Uso: node main/test-gestion-humana-sin-afiliaciones.js

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RAIZ = path.join(__dirname, '..');
const DIR_GH = path.join(RAIZ, 'modules', 'gestion-humana');

// -- Lectura del estado real del repo -----------------------------------------
function leer(rel) {
    const p = path.join(RAIZ, rel);
    if (!fs.existsSync(p)) return null;
    return fs.readFileSync(p, 'utf8');
}
function leerModulos(dir, prefijo, acc) {
    acc = acc || {};
    if (!fs.existsSync(dir)) return acc;
    fs.readdirSync(dir).forEach(function (nombre) {
        const full = path.join(dir, nombre);
        const rel = prefijo + '/' + nombre;
        if (fs.statSync(full).isDirectory()) leerModulos(full, rel, acc);
        else if (/\.(js|html|css)$/.test(nombre)) acc[rel] = leer(rel);
    });
    return acc;
}

const ORIGINAL = {
    shell: leer('index.html'),
    home: leer('modules/gestion-humana/gestion-humana-home.js'),
    baseJs: leer('modules/gestion-humana/base-personal/index.js'),
    bridge: leer('main/gestion-humana-bridge.js'),
    schema: leer('main/gestion-humana-schema-sql.js'),
    preload: leer('preload.js'),
    carpetas: leer('modules/gestion-humana/carpetas/index.js'),
    modulos: leerModulos(DIR_GH, 'gestion-humana'),
    smoke: leer('Temp/smoke-afiliaciones.js')
};

// Las 4 rutas de la vista que se borraron (con prefijo de modules/).
const RUTAS_VISTA = [
    'gestion-humana/afiliaciones/index.js',
    'gestion-humana/afiliaciones/index.css',
    'gestion-humana/afiliaciones/index.html'
];

// Los 4 canales que usaba la vista y que hoy usa la ficha del trabajador.
const CANALES = [
    'ghListDocumentosAfiliaciones',
    'ghSubirDocumentoAfiliacion',
    'ghAbrirDocumentoAfiliacion',
    'ghEliminarDocumentoAfiliacion'
];

// -- Utilidades ---------------------------------------------------------------
// Mutar sin usar String.replace con $ (trampa del PROMPT.md): split/join, y si
// el texto no aparece exactamente una vez, revienta (la mordida no aplicó).
function mutar(texto, antes, despues) {
    const partes = String(texto).split(antes);
    if (partes.length !== 2) {
        throw new Error('la mutacion no aplico (no estaba o estaba mas de una vez): ' + String(antes).slice(0, 70));
    }
    return partes.join(despues);
}

// -- Mini-DOM del home --------------------------------------------------------
function crearElemento() {
    return {
        tagName: 'div', innerHTML: '', className: '', textContent: '', value: '',
        style: {}, dataset: {}, attrs: {},
        classList: { add: function () {}, remove: function () {}, toggle: function () {}, contains: function () { return false; } },
        appendChild: function (hijo) { this.hijos = this.hijos || []; this.hijos.push(hijo); return hijo; },
        removeChild: function () {},
        insertBefore: function () {},
        setAttribute: function (k, v) { this.attrs[k] = v; },
        getAttribute: function (k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
        removeAttribute: function (k) { delete this.attrs[k]; },
        addEventListener: function () {},
        removeEventListener: function () {},
        querySelector: function () { return null; },
        querySelectorAll: function () { return []; },
        closest: function () { return null; },
        focus: function () {},
        click: function () {},
        getBoundingClientRect: function () { return { top: 0, left: 0, width: 100, height: 20, bottom: 20, right: 100 }; },
        scrollIntoView: function () {}
    };
}
function sandboxHome() {
    const win = {
        addEventListener: function () {},
        removeEventListener: function () {},
        parent: undefined,
        location: { href: 'http://localhost/' },
        getComputedStyle: function () { return { getPropertyValue: function () { return ''; } }; }
    };
    const sandbox = {
        console: console,
        setTimeout: setTimeout, clearTimeout: clearTimeout, setInterval: setInterval, clearInterval: clearInterval,
        Promise: Promise, Math: Math, Date: Date, JSON: JSON, Intl: Intl,
        String: String, Number: Number, Boolean: Boolean, Array: Array, Object: Object,
        RegExp: RegExp, Error: Error, isNaN: isNaN, parseInt: parseInt, parseFloat: parseFloat,
        document: {
            createElement: crearElemento,
            createDocumentFragment: function () { return crearElemento(); },
            body: { appendChild: function () {}, style: {}, classList: { add: function () {}, remove: function () {} } },
            documentElement: { style: {}, classList: { add: function () {}, remove: function () {} } },
            addEventListener: function () {},
            removeEventListener: function () {},
            querySelector: function () { return null; },
            querySelectorAll: function () { return []; },
            getElementById: function () { return null; }
        },
        window: win
    };
    win.window = win;
    sandbox.globalThis = sandbox;
    vm.createContext(sandbox);
    return sandbox;
}

// El array real de areas del home: se EXTRAE del codigo y se evalua, para que
// el test mire las mismas 8 areas que el navegador.
function extraerAreas(homeJs) {
    const m = /var CARDS = (\[[\s\S]*?\n {4}\]);/.exec(homeJs);
    if (!m) return null;
    const ctx = vm.createContext({
        kpis: { personalActivos: 3, personalTotal: 5, contratacionesEnProceso: 2, completados: 1 }
    });
    return vm.runInContext('(function () { return ' + m[1] + '; }).call(globalThis)', ctx);
}

// -- Mini-DOM de Base Personal ------------------------------------------------
function sandboxBase(electronAPI) {
    const win = {
        BasePersonalComponent: null,
        electronAPI: electronAPI,
        KAIRToast: { show: function () {}, success: function () {}, error: function () {}, info: function () {} },
        KairConfirm: { confirm: async function () { return true; } },
        parent: undefined,
        addEventListener: function () {},
        removeEventListener: function () {},
        getComputedStyle: function () { return { getPropertyValue: function () { return ''; } }; }
    };
    const sandbox = {
        console: console,
        setTimeout: setTimeout, clearTimeout: clearTimeout,
        Promise: Promise, Math: Math, Date: Date, JSON: JSON, Intl: Intl,
        String: String, Number: Number, Boolean: Boolean, Array: Array, Object: Object,
        RegExp: RegExp, Error: Error, isNaN: isNaN, parseInt: parseInt, parseFloat: parseFloat,
        document: {
            createElement: crearElemento,
            body: { appendChild: function () {}, style: {} },
            addEventListener: function () {},
            removeEventListener: function () {},
            querySelector: function () { return null; },
            querySelectorAll: function () { return []; }
        },
        fetch: async function () { throw new Error('sin red en el test'); },
        sessionStorage: { getItem: function () { return null; }, removeItem: function () {}, setItem: function () {} },
        window: win
    };
    win.window = win;
    sandbox.globalThis = sandbox;
    vm.createContext(sandbox);
    return sandbox;
}

// El modal de la ficha: sabe devolver las 4 cajas del certificado.
function modalMock() {
    const boxes = {};
    const botones = [];
    return {
        boxes: boxes,
        botones: botones,
        querySelector: function (sel) {
            const m = /^\[data-af-doc="([a-z]+)"\]$/.exec(sel);
            if (m) {
                if (!boxes[m[1]]) boxes[m[1]] = { innerHTML: '' };
                return boxes[m[1]];
            }
            return null;
        },
        querySelectorAll: function (sel) {
            if (sel === '.bp-af-doc [data-doc-action]' || sel === '[data-doc-action]') return botones;
            return [];
        }
    };
}
function botonMock(attrs) {
    return {
        attrs: attrs,
        disabled: false,
        onclick: null,
        getAttribute: function (k) {
            return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null;
        }
    };
}

// El trabajador de muestra (para el HTML del modal).
const TRABAJADOR = {
    id: 'bp-1', nombres: 'Ana', apellidos: 'Restrepo', cedula: '14014064',
    cargo: 'Operaria', sedeId: 'S1', estado: 'activo', activoS400: 1,
    fechaNacimiento: '1990-05-10', fechaIngreso: '2020-01-15',
    eps: 'Sura EPS', pension: 'Porvenir', arl: 'Colmena', cajaCompensacion: 'Cajacopi',
    email: 'ana@ejemplo.co', telefono: '3001112233', celular: '3011112233',
    tipoDocumento: 'CC', numeroCuenta: '1234567890', banco: 'Bancolombia'
};

// Los 4 slots que devuelve el puente (2 con certificado, 2 sin).
const SLOTS = [
    { tipoAfiliacion: 'eps', doc: { id: 'daf-eps', nombreArchivo: 'cert-eps.pdf', tamanoBytes: 2048 } },
    { tipoAfiliacion: 'pension', doc: null },
    { tipoAfiliacion: 'arl', doc: { id: 'daf-arl', nombreArchivo: 'cert-arl.pdf', tamanoBytes: 1048576 } },
    { tipoAfiliacion: 'caja', doc: null }
];

// -- La corrida ----------------------------------------------------------------
async function correr(A) {
    const rojos = [];
    let total = 0;
    let seccion = '';
    function Abrir(nombre) { seccion = nombre; }
    function ok(cond, label) {
        total++;
        if (!cond) rojos.push(seccion + ' :: ' + label);
    }

    // =========================================================== 1 · EL HOME
    Abrir('1 · el home');

    let nav = null, titulos = null, areas = null, homeCargo = false;
    try {
        const sb = sandboxHome();
        vm.runInContext(A.home, sb, { filename: 'gestion-humana-home.js' });
        nav = sb.GESTION_HUMANA_NAV;
        titulos = sb.GESTION_HUMANA_TITLES;
        areas = extraerAreas(A.home);
        homeCargo = true;
    } catch (e) {
        rojos.push('1 · el home :: el home no cargo (' + e.message + ')');
    }

    ok(homeCargo, 'el home carga');
    ok(Array.isArray(nav) && nav.every(function (n) { return n.id !== 'afiliaciones'; }),
        'el nav no tiene la vista "afiliaciones"');
    // 📦1137 · La Fase A partió el módulo en dos y agregó la vista "seleccion":
    // el nav global pasó de 9 a 10 entradas (9 vistas + el resumen).
    ok(Array.isArray(nav) && nav.length === 10, 'el nav tiene 10 entradas (antes 9)');
    ok(titulos && !Object.prototype.hasOwnProperty.call(titulos, 'afiliaciones'),
        'los titulos no tienen la entrada "afiliaciones"');
    ok(!/case 'afiliaciones'/.test(A.home), 'el switch de vistas no tiene el case "afiliaciones"');
    ok(!/AfiliacionesComponent/.test(A.home), 'el home ya no menciona AfiliacionesComponent');

    ok(Array.isArray(areas), 'el array de areas del home se puede leer');
    // 📦1137 · Por la misma vista nueva: las áreas pasaron de 8 a 9.
    ok(Array.isArray(areas) && areas.length === 9, 'el home tiene 9 areas (antes 8)');
    ok(Array.isArray(areas) && areas.every(function (c) { return c.view !== 'afiliaciones'; }),
        'ninguna area del home es "afiliaciones"');

    // El conteo de vistas NO puede ser un texto fijo: sale de CARDS.length.
    ok(/CARDS\.length \+ ' vistas'/.test(A.home), 'el conteo de vistas sale de CARDS.length');
    ok(!/>9 vistas</.test(A.home) && !/'9 vistas'/.test(A.home), 'no queda el texto fijo "9 vistas"');

    // =================================================== 2 · LA VISTA, FUERA
    Abrir('2 · la vista se borro');

    RUTAS_VISTA.forEach(function (ruta) {
        ok(!A.modulos[ruta], 'no existe el archivo ' + ruta);
    });
    ok(!/modules\/gestion-humana\/afiliaciones/.test(A.shell), 'index.html no carga la vista');
    ok(A.smoke === null, 'no existe el smoke de la vista (Temp/smoke-afiliaciones.js)');

    // Ningun modulo del area puede volver a definir el componente.
    var conComponente = Object.keys(A.modulos).filter(function (ruta) {
        return typeof A.modulos[ruta] === 'string' && /AfiliacionesComponent/.test(A.modulos[ruta]);
    });
    ok(conComponente.length === 0, 'ningun modulo define AfiliacionesComponent (quedaron: ' + conComponente.join(', ') + ')');

    // ================================ 3 · LOS 4 CERTIFICADOS EN LA FICHA
    Abrir('3 · los certificados en la ficha');

    const llamadas = { list: [], abrir: [], subir: [], eliminar: [] };
    const electronAPI = {
        ghListDocumentosAfiliaciones: async function (p) {
            llamadas.list.push(p);
            return { success: true, data: { documentos: SLOTS, count: 2 } };
        },
        ghAbrirDocumentoAfiliacion: async function (p) { llamadas.abrir.push(p); return { success: true }; },
        ghSubirDocumentoAfiliacion: async function (p) {
            llamadas.subir.push(p);
            return { success: true, data: { doc: { id: 'daf-nuevo', nombreArchivo: 'nuevo.pdf', tamanoBytes: 1024 } } };
        },
        ghEliminarDocumentoAfiliacion: async function (p) { llamadas.eliminar.push(p); return { success: true }; }
    };

    let Comp = null;
    try {
        const sb = sandboxBase(electronAPI);
        vm.runInContext(A.baseJs, sb, { filename: 'base-personal/index.js' });
        Comp = sb.window.BasePersonalComponent;
    } catch (e) {
        rojos.push('3 · los certificados en la ficha :: Base Personal no cargo (' + e.message + ')');
    }
    ok(!!Comp, 'Base Personal carga');

    if (Comp) {
        const inst = new Comp(crearElemento(), 'EMPRESA S.A.S.', 'GH', 'base-personal', null);

        ok(typeof inst._loadAfiliacionDocs === 'function', 'existe _loadAfiliacionDocs');
        ok(typeof inst._renderAfilDoc === 'function', 'existe _renderAfilDoc');
        ok(typeof inst._bindAfilDocActions === 'function', 'existe _bindAfilDocActions');

        // 3.1 · El HTML de la ficha tiene las 4 cajas de certificado.
        let htmlModal = '';
        try {
            htmlModal = inst._renderDetailModal(TRABAJADOR);
        } catch (e) {
            rojos.push('3 · los certificados en la ficha :: _renderDetailModal revienta (' + e.message + ')');
        }
        const slots = htmlModal.match(/data-af-doc="([a-z]+)"/g) || [];
        const slotsUnicos = {};
        slots.forEach(function (s) { slotsUnicos[s.replace(/data-af-doc="|"/g, '')] = true; });
        ok(slotsUnicos.eps === true, 'la ficha tiene la caja del certificado EPS');
        ok(slotsUnicos.pension === true, 'la ficha tiene la caja del certificado Pensión');
        ok(slotsUnicos.arl === true, 'la ficha tiene la caja del certificado ARL');
        ok(slotsUnicos.caja === true, 'la ficha tiene la caja del certificado Caja');
        ok(slots.length === 4, 'la ficha tiene exactamente 4 cajas de certificado');

        // 3.2 · Sin certificado: lo dice y ofrece subir.
        const modal = modalMock();
        inst._renderAfilDoc(modal, 'eps', null);
        const htmlVacio = modal.boxes.eps ? modal.boxes.eps.innerHTML : '';
        ok(htmlVacio.indexOf('Sin certificado') >= 0, 'sin certificado muestra "Sin certificado"');
        ok(htmlVacio.indexOf('data-doc-action="subir"') >= 0, 'sin certificado ofrece el botón Subir');
        ok(htmlVacio.indexOf('data-doc-tipo="eps"') >= 0, 'el botón Subir sabe a qué slot es');

        // 3.3 · Con certificado: nombre, tamaño y las 3 acciones.
        inst._renderAfilDoc(modal, 'arl', SLOTS[2].doc);
        const htmlLleno = modal.boxes.arl ? modal.boxes.arl.innerHTML : '';
        ok(htmlLleno.indexOf('cert-arl.pdf') >= 0, 'con certificado muestra el nombre del archivo');
        ok(htmlLleno.indexOf('1 MB') >= 0, 'con certificado muestra el tamaño legible');
        ok(htmlLleno.indexOf('data-doc-action="ver"') >= 0, 'con certificado ofrece Ver');
        ok(htmlLleno.indexOf('data-doc-action="reemplazar"') >= 0, 'con certificado ofrece Reemplazar');
        ok(htmlLleno.indexOf('data-doc-action="eliminar"') >= 0, 'con certificado ofrece Eliminar');

        // 3.4 · La carga real: pide los 4 slots y los pinta.
        const modal2 = modalMock();
        await inst._loadAfiliacionDocs(modal2, 'bp-1');
        ok(llamadas.list.length === 1, 'la ficha pide los certificados una vez');
        ok(llamadas.list[0] && llamadas.list[0].trabajadorId === 'bp-1', 'la ficha pide los certificados del trabajador');
        ok(llamadas.list[0] && llamadas.list[0].companyName === 'EMPRESA S.A.S.', 'la ficha pide los certificados de su empresa');
        ok(Object.keys(modal2.boxes).length === 4, 'la ficha pinta las 4 cajas de certificado');
        ok(modal2.boxes.eps && modal2.boxes.eps.innerHTML.indexOf('cert-eps.pdf') >= 0, 'la caja EPS muestra su certificado');
        ok(modal2.boxes.pension && modal2.boxes.pension.innerHTML.indexOf('Sin certificado') >= 0, 'la caja Pensión avisa que no hay certificado');
        ok(modal2.boxes.arl && modal2.boxes.arl.innerHTML.indexOf('cert-arl.pdf') >= 0, 'la caja ARL muestra su certificado');
        ok(modal2.boxes.caja && modal2.boxes.caja.innerHTML.indexOf('Sin certificado') >= 0, 'la caja Caja avisa que no hay certificado');

        // 3.5 · Las acciones usan LOS MISMOS canales que usaba la vista.
        const bVer = botonMock({ 'data-doc-action': 'ver', 'data-doc-id': 'daf-eps' });
        const bSubir = botonMock({ 'data-doc-action': 'subir', 'data-doc-tipo': 'eps' });
        const bEliminar = botonMock({ 'data-doc-action': 'eliminar', 'data-doc-id': 'daf-eps', 'data-doc-nombre': 'cert-eps.pdf' });
        modal2.botones.push(bVer, bSubir, bEliminar);
        inst._bindAfilDocActions(modal2, 'bp-1');
        ok(!!bVer.onclick, 'el botón Ver queda con su handler');
        ok(!!bSubir.onclick, 'el botón Subir queda con su handler');
        ok(!!bEliminar.onclick, 'el botón Eliminar queda con su handler');

        if (bVer.onclick) await bVer.onclick();
        ok(llamadas.abrir.length === 1, 'Ver abre el certificado por el canal ghAbrirDocumentoAfiliacion');
        ok(llamadas.abrir[0] && llamadas.abrir[0].documentoId === 'daf-eps', 'Ver manda el id del documento');

        if (bSubir.onclick) await bSubir.onclick();
        ok(llamadas.subir.length === 1, 'Subir guarda por el canal ghSubirDocumentoAfiliacion');
        ok(llamadas.subir[0] && llamadas.subir[0].tipoAfiliacion === 'eps', 'Subir manda el slot del certificado');
        ok(llamadas.subir[0] && llamadas.subir[0].trabajadorId === 'bp-1', 'Subir manda el trabajador');

        if (bEliminar.onclick) await bEliminar.onclick();
        ok(llamadas.eliminar.length === 1, 'Eliminar borra por el canal ghEliminarDocumentoAfiliacion');
        ok(llamadas.eliminar[0] && llamadas.eliminar[0].documentoId === 'daf-eps', 'Eliminar manda el id del documento');

        // 3.6 · Los 4 canales que usaba la vista siguen siendo los del modulo.
        CANALES.forEach(function (canal) {
            ok(A.baseJs.indexOf(canal) >= 0, 'la ficha usa el canal ' + canal);
            ok(A.preload.indexOf(canal) >= 0, 'el preload expone el canal ' + canal);
        });
    }

    // ========================== 4 · LO QUE NO SE TOCA (los guardarrailes)
    Abrir('4 · lo que no se toca');

    ['gh:list-documentos-afiliaciones', 'gh:subir-documento-afiliacion',
        'gh:eliminar-documento-afiliacion', 'gh:obtener-documento-afiliacion',
        'gh:abrir-documento-afiliacion'].forEach(function (canal) {
        ok(A.bridge.indexOf("'" + canal + "'") >= 0, 'el puente sigue registrando ' + canal);
    });
    ok(A.bridge.indexOf('AfiliacionesComponent') < 0, 'el puente nuncamentiono el componente de la vista');

    ok(/CREATE TABLE IF NOT EXISTS gh_documentos_afiliaciones\s*\(/.test(A.schema), 'la tabla gh_documentos_afiliaciones sigue existiendo');
    ok(/UNIQUE\(empresa_id, trabajador_id, tipo_afiliacion\)/.test(A.schema), 'la tabla sigue con 1 certificado por slot');
    ok(A.schema.indexOf('eps | pension | arl | caja') >= 0, 'la tabla sigue guardando los 4 tipos de afiliación');

    // Carpetas NO lee datos de afiliación: abre soportes en lectura, nada más.
    ok(!/\beps\b/.test(A.carpetas), 'Carpetas no lee el dato EPS');
    ok(!/\barl\b/.test(A.carpetas), 'Carpetas no lee el dato ARL');
    ok(!/\bpension\b/.test(A.carpetas), 'Carpetas no lee el dato de Pensión');
    ok(A.carpetas.indexOf('cajaCompensacion') < 0, 'Carpetas no lee el dato de Caja');
    ok(A.carpetas.indexOf('_abrirSoporteContratacion') >= 0, 'Carpetas sigue abriendo los soportes del pipeline');

    return { total: total, rojos: rojos };
}

// -- Las mordidas --------------------------------------------------------------
// Cada una muta el codigo real. Si NO hace caer el test, el test no esta
// probando lo que dice.
const MORDIDAS = [
    {
        nombre: 'la seccion vuelve al nav',
        muta: function (A) {
            A.home = mutar(A.home,
                "  { id: 'personal',      label: 'Base de Personal'",
                "  { id: 'afiliaciones',  label: 'Afiliaciones',     shortLabel: 'Afiliaciones', icon: 'shield',    group: 'Gestión' },\n  { id: 'personal',      label: 'Base de Personal'");
        }
    },
    {
        nombre: 'la seccion vuelve al switch de vistas',
        muta: function (A) {
            A.home = mutar(A.home,
                "      case 'firma-electronica':",
                "      case 'afiliaciones':\n        this._mountExistingView(content, 'AfiliacionesComponent', 'Afiliaciones');\n        break;\n      case 'firma-electronica':");
        }
    },
    {
        nombre: 'la seccion vuelve al grid de areas',
        muta: function (A) {
            A.home = mutar(A.home,
                "      { view: 'vacaciones',",
                "      { view: 'afiliaciones', icon: 'shield', accent: '#0891b2', tint: 'rgba(8,145,178,.12)',\n        title: 'Afiliaciones', sub: 'Seguridad social', desc: 'Estado 4/4 de cada trabajador.' },\n      { view: 'vacaciones',");
        }
    },
    {
        nombre: 'el conteo de vistas vuelve a ser un texto fijo',
        muta: function (A) {
            A.home = mutar(A.home,
                "countEl.textContent = CARDS.length + ' vistas';",
                "countEl.textContent = '9 vistas';");
        }
    },
    {
        nombre: 'la vista vuelve a existir en el repo',
        muta: function (A) {
            A.modulos[RUTAS_VISTA[0]] = 'class AfiliacionesComponent {}\nwindow.AfiliacionesComponent = AfiliacionesComponent;';
        }
    },
    {
        nombre: 'index.html vuelve a cargar la vista',
        muta: function (A) {
            A.shell = mutar(A.shell,
                '  <script src="modules/gestion-humana/gestion-humana-home.js',
                '  <script src="modules/gestion-humana/afiliaciones/index.js?v=GH-20261130-vuelve"></script>\n  <script src="modules/gestion-humana/gestion-humana-home.js');
        }
    },
    {
        nombre: 'falta la caja del certificado ARL',
        muta: function (A) {
            A.baseJs = mutar(A.baseJs,
                "afilCard('fa-hard-hat', 'ARL', 'arl', p.arl, 'arl')",
                "afilCard('fa-hard-hat', 'ARL', 'arl', p.arl)");
        }
    },
    {
        nombre: 'el canal de abrir el certificado se renombra',
        muta: function (A) {
            A.baseJs = mutar(A.baseJs, 'ghAbrirDocumentoAfiliacion', 'ghAbrirDocumentoAfiliacionXX');
        }
    },
    {
        nombre: 'el puente deja de registrar un handler',
        muta: function (A) {
            A.bridge = mutar(A.bridge, "'gh:abrir-documento-afiliacion'", "'gh:abrir-documento-afiliacion-xx'");
        }
    },
    {
        nombre: 'la tabla de certificados desaparece del schema',
        muta: function (A) {
            A.schema = mutar(A.schema, 'CREATE TABLE IF NOT EXISTS gh_documentos_afiliaciones', 'CREATE TABLE IF NOT EXISTS gh_documentos_afiliaciones_borrada');
        }
    },
    {
        nombre: 'Carpetas empieza a leer datos de afiliacion',
        muta: function (A) {
            A.carpetas = mutar(A.carpetas, 'var PAGE_SIZE = 8;', 'var PAGE_SIZE = 8;\n  var eps = personal.eps;\n  var pension = personal.pension;');
        }
    },
    {
        nombre: 'vuelve el smoke de la vista',
        muta: function (A) {
            A.smoke = '// Temp/smoke-afiliaciones.js\n';
        }
    }
];

// -- La corrida ----------------------------------------------------------------
(async function () {
    console.log('── 1 · el codigo real ─────────────────────────────────────────');
    const res = await correr(ORIGINAL);
    if (res.rojos.length) {
        console.log('\n❌ ' + res.rojos.length + ' checks FALLARON con el codigo real:');
        res.rojos.forEach(function (r) { console.log('   [FAIL] ' + r); });
        process.exit(1);
    }
    console.log('   ' + res.total + '/' + res.total + ' checks OK');

    console.log('\n── 2 · las mordidas (el test tiene que caerse) ─────────────────');
    let mudas = 0;
    for (const m of MORDIDAS) {
        const A = Object.assign({}, ORIGINAL);
        A.modulos = Object.assign({}, ORIGINAL.modulos);
        let r;
        try {
            m.muta(A);
            r = await correr(A);
        } catch (e) {
            console.log('   [OK  ] ' + m.nombre + ' → la mutacion no aplico (' + e.message + ')');
            continue;
        }
        if (r.rojos.length === 0) {
            console.log('   [FALLA] la mordida NO MUERDE: ' + m.nombre);
            mudas++;
        } else {
            console.log('   [OK  ] ' + m.nombre + ' → ' + r.rojos.length + ' checks rojos');
        }
    }
    if (mudas) {
        console.log('\n❌ ' + mudas + ' mordidas no muerden: el test no esta probando lo que dice');
        process.exit(1);
    }
    console.log('\n✅ Gestión Humana ya no tiene la sección de Afiliaciones:');
    console.log('   los 4 certificados (EPS/Pensión/ARL/Caja) quedan en la ficha del');
    console.log('   trabajador, con los mismos canales y la misma tabla de siempre.');
})();
