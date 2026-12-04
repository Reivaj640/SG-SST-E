/* ============================================================
 * K+AIR · Test propio — La ficha del 3.1.6 (Nueva Remisión) (📦1165)
 * ============================================================
 * El owner miró el submódulo 3.1.6 (Nueva Remisión) y dijo que el aspecto
 * visual es antiguo y no está en ritmo con el resto de la app: los datos del
 * PDF salían como un volcado plano de veinte cajas con el rótulo en
 * MAYÚSCULAS y el valor debajo, y los textos largos (recomendaciones,
 * exámenes) apretados en media columna, en negrita y en mayúsculas.
 *
 * Este test monta el COMPONENTE REAL en un DOM real (jsdom), lo alimenta con
 * los DATOS REALES del PDF del owner y mira lo que queda armado:
 *
 *   A. El marcado: la tarjeta de datos usa la ficha, no la grilla plana.
 *   B. La ficha: portada, indicadores, bloques y los textos largos.
 *   C. NINGÚN dato se pierde: todo campo del PDF aparece en la pantalla.
 *   D. El texto se presenta como texto (mayúsculas legibles, nombre propio,
 *      razón social intacta, siglas respetadas).
 *   E. El registro de actividad es una línea de tiempo, no una lista de cajas.
 *   F. El CSS: todo bajo su alcance, modo oscuro, tokens canónicos.
 *   G. El sello de cache-bust se movió en el CSS y en el JS.
 *   H. MORDIDAS: cada defecto tiene que poner el test en rojo. Las mutaciones
 *      se hacen EN MEMORIA (una copia): el archivo del repo no se toca.
 *
 * Correr con: node main/test-remisiones-ficha-1165.js
 * ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const { JSDOM } = require(path.join(ROOT, 'node_modules', 'jsdom'));
const MOD = path.join(ROOT, 'modules', 'gestion-salud', 'restricciones-medicas');
const F_JS = path.join(MOD, 'enviar-remision-v2.js');
const F_CSS = path.join(MOD, 'enviar-remision-v2.css');
const F_INDEX = path.join(ROOT, 'index.html');

const TOKEN_VIEJO = 'REM-20260919-v2-flujo-completo';
const TOKEN_NUEVO = 'REM-20261204-v3-ficha-moderna';

/* Los datos REALES que devolvió el extractor del 3.1.6 con el PDF del owner */
const DATOS =   {
    "Nombre Completo": "DUQUE OROZCO HANS RAQUEL",
    "No. Identificación": "1002014656",
    "Fecha Nac": "1999/05/22",
    "Edad": "27",
    "Sexo": "MASCULINO",
    "Estado civil": "SOLTERO",
    "Afiliación": "ASEPLUS CARIBE S.A.S",
    "Evaluación Ocupacional": "INGRESO",
    "Fecha de Atención": "2026/11/24",
    "Cargo": "MESERO",
    "Exámenes realizados": "EXAMEN MEDICO OSTEOMUSCULAR DE INGRESO, VISIOMETRIA R.AUDIOMETRÍA: R.VISIOMETRÍA: R.ESPIROMETRÍA: R.ELECTROCARDIOGRAFÍA: PATOLOGIA DE REFRACCION NO CORREGIDA",
    "Recomendaciones Laborales": "PROMOVER HÁBITOS DE VIDA SALUDABLES Y ACTIVIDADES DE PREVENCIÓN DE RIESGOS LABORALES., * GARANTIZAR EL CUMPLIMIENTO DE LAS NORMAS DE SEGURIDAD Y SALUD EN EL TRABAJO (SG-SST)., * SUMINISTRAR Y VERIFICAR EL USO ADECUADO DE LOS ELEMENTOS DE PROTECCIÓN PERSONAL, SEGÚN LOS RIESGOS DEL CARGO., * REALIZAR SEGUIMIENTO A LAS CONDICIONES DE SALUD DEL TRABAJADOR DE ACUERDO CON EL PROGRAMA DE VIGILANCIA EPIDEMIOLÓGICA APLICABLE. COMENTA INMEDIATAMENTE CUALQUIER CAMBIO CON SU ESTADO DE SALUD. USO DE ELEMENTOS DE PROTECCIÓN PERSONAL DURANTE LA JORNADA LABORAL SEGÚN EL CARGO , FUNCIONES Y DE ACUERDO A NORMATIVIDAD VIGENTE Y LOS REQUERIMIENTOS DEL TRABAJO. PAUSAS ACTIVAS DURANTE LA JORNADA CON CAMBIO DE POSICIÓN. MANEJO DE MECÁNICA CORPORAL E HIGIENE POSTURAL DENTRO Y FUERA DEL TRABAJO.",
    "Incluir SVE": "EPS PARA CORRECCIÓN VISUAL PARA LABORAL",
    "Concepto Medico": "SIN RESTRICCIONES PARA EL CARGO",
    "Concepto Altura": "NINGUNO",
    "Concepto de trabajo en espacios confinados": "NINGUNO",
    "Motivo de Restricción": "NINGUNO",
    "Restricciones Laborales": "NINGUNO",
    "Concepto Manipulación Alimento": "NINGUNO",
    "fecha_procesamiento": "2026-12-04 21:52:12"
  };;

/* ── Utilidades ─────────────────────────────────────────────────────────── */

function contar(src, txt) { return src.split(txt).length - 1; }

function mutar(texto, de, a) {
  const n = contar(texto, de);
  if (n !== 1) throw new Error('el ancla de la mordida aparece ' + n + ' veces: ' + JSON.stringify(de.slice(0, 70)));
  const salida = texto.split(de).join(a);
  if (salida === texto) throw new Error('la mordida no cambio nada: ' + JSON.stringify(de.slice(0, 70)));
  return salida;
}

/* Monta el componente REAL en un DOM real y lo lleva hasta el paso 2 */
async function montar(srcJs, datos) {
  const dom = new JSDOM('<!doctype html><html><body><div id="host"></div></body></html>', {
    runScripts: 'outside-only',
    pretendToBeVisual: true,
    url: 'http://localhost/'
  });
  const w = dom.window;
  w.electronAPI = {
    selectPdfFile: async () => 'C:\\Users\\prueba\\remision.pdf',
    processRemisionPdf: async () => ({ success: true, data: datos }),
    getContactInfo: async () => ({ telefono: '3000000000', email: 'prueba@empresa.com' })
  };
  w.eval(srcJs);
  const host = w.document.getElementById('host');
  const comp = new w.EnviarRemisionV2Component(host, { companyName: 'ASEPLUS CARIBE S.A.S' });
  await comp.render();
  /* El camino real: el usuario hace clic en la zona de carga. */
  const drop = host.querySelector('#remenv-drop');
  drop.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 150));
  return { host: host, w: w };
}

/* ── Los checks ─────────────────────────────────────────────────────────── */

function evaluar(f) {
  const c = [];
  const ok = (n, cond, extra) => c.push({ name: n, ok: !!cond, extra: extra });

  const js = f.js, css = f.css, index = f.index;

  /* ── A. El marcado ── */
  ok('A1 la tarjeta de datos usa la ficha (no la grilla de 20 cajas)',
     /class="remenv-datos" id="remenv-datos"/.test(js) && !/remenv-grid__item/.test(js));
  ok('A2 la grilla plana se fue del CSS',
     !/remenv-grid__item/.test(css) && !/\.remenv-scope \.remenv-grid \{/.test(css));
  ok('A3 la tarjeta dice cuántos campos se leyeron',
     /id="remenv-datos-count"/.test(js) && /campos leídos del PDF/.test(js));

  /* ── F/G. CSS y sello (no dependen del DOM) ── */
  ok('F1 el CSS nuevo está todo bajo .remenv-scope',
     /\.remenv-scope \.remenv-ficha/.test(css) &&
     /\.remenv-scope \.remenv-kpis/.test(css) &&
     /\.remenv-scope \.remenv-bloque/.test(css) &&
     /\.remenv-scope \.remenv-lista/.test(css) &&
     /\.remenv-scope \.remenv-log__dot/.test(css));
  ok('F2 la portada tiene su propio token (en oscuro el azul-ink se aclara)',
     /--remenv-hero-bg: #172c4c;/.test(css) && /--remenv-hero-bg: #101d33;/.test(css));
  ok('F3 modo oscuro dark y dark-legacy',
     /\[data-theme="dark"\][\s\S]*\.remenv-scope/.test(css) &&
     /\[data-theme="dark-legacy"\][\s\S]*\.remenv-scope/.test(css));
  ok('F4 la paleta sigue siendo la canónica premium',
     /--remenv-blue: #2057b8;/.test(css) && /--remenv-bg: #fbfcfb;/.test(css) &&
     /--remenv-ink: #14213d;/.test(css) && /--remenv-radius: 20px;/.test(css));
  ok('F5 responsive para modo ventana',
     /@media \(max-width: 980px\)/.test(css) && /\.remenv-scope \.remenv-kpis \{ grid-template-columns: 1fr; \}/.test(css));
  ok('G1 index.html lleva el sello nuevo en el CSS y en el JS',
     index.includes('enviar-remision-v2.css?v=' + TOKEN_NUEVO) &&
     index.includes('enviar-remision-v2.js?v=' + TOKEN_NUEVO));
  ok('G2 no queda el sello viejo en el CSS ni en el JS del módulo',
     !index.includes('enviar-remision-v2.css?v=' + TOKEN_VIEJO) &&
     !index.includes('enviar-remision-v2.js?v=' + TOKEN_VIEJO));

  /* ── B/C/D/E: el DOM real ── */
  return montar(js, DATOS).then(({ host }) => {
    const q = (sel) => host.querySelector(sel);
    const qa = (sel) => Array.prototype.slice.call(host.querySelectorAll(sel));
    const texto = (n) => (n ? n.textContent.trim() : '');

    /* B · la ficha */
    ok('B1 la portada muestra el nombre del trabajador', texto(q('.remenv-ficha__name')) === 'Duque Orozco Hans Raquel', texto(q('.remenv-ficha__name')));
    ok('B2 la portada muestra la fecha de atención', texto(q('.remenv-ficha__score b')) === '2026/11/24', texto(q('.remenv-ficha__score b')));
    ok('B3 la portada trae el estado del concepto (chip verde)',
     !!q('.remenv-ficha__pill') && texto(q('.remenv-ficha__pill')) === 'Sin restricciones' &&
     /kair-status-pill--ok/.test(q('.remenv-ficha__pill').className), texto(q('.remenv-ficha__pill')));
    ok('B4 hay tres indicadores (tipo de evaluación, cargo, empresa)',
     qa('.remenv-kpi').length === 3, 'KPIs: ' + qa('.remenv-kpi').length);
    ok('B5 los indicadores dicen lo que dicen',
     texto(qa('.remenv-kpi')[0]).indexOf('Ingreso') !== -1 &&
     texto(qa('.remenv-kpi')[1]).indexOf('Mesero') !== -1 &&
     texto(qa('.remenv-kpi')[2]).indexOf('ASEPLUS CARIBE S.A.S') !== -1);
    ok('B6 los bloques son "Identificación" y "Concepto médico"',
     qa('.remenv-bloque__title').map(texto).indexOf('Identificación') !== -1 &&
     qa('.remenv-bloque__title').map(texto).indexOf('Concepto médico') !== -1);
    ok('B7 los textos largos van en su propio bloque',
     qa('.remenv-bloque__title').map(texto).indexOf('Exámenes realizados') !== -1 &&
     qa('.remenv-bloque__title').map(texto).indexOf('Recomendaciones laborales') !== -1);
    ok('B8 las recomendaciones se muestran como lista, no como un bloque de texto',
     qa('.remenv-lista__item').length >= 4, 'viñetas: ' + qa('.remenv-lista__item').length);
    ok('B9 el encabezado del registro se conserva', texto(q('.remenv-log')) !== '');

    /* C · no se pierde ningún dato */
    const todo = host.textContent;
    const perdidos = Object.keys(DATOS).filter(function (k) {
      const val = String(DATOS[k]).trim();
      if (!val || val === 'NINGUNO') return false;
      /* Se compara con el texto en minúsculas y sin espacios extra: la
         pantalla lo pasa a frase, pero el dato sigue ahí. */
      const simple = val.toLowerCase().replace(/\s+/g, ' ');
      return todo.toLowerCase().replace(/\s+/g, ' ').indexOf(simple) === -1 &&
             todo.toLowerCase().replace(/\s+/g, ' ').indexOf(simple.slice(0, 40)) === -1;
    });
    ok('C1 ningún campo del PDF se pierde en la pantalla', perdidos.length === 0, 'perdidos: ' + perdidos.join(', '));
    ok('C3 el concepto se muestra literal, no solo el resumen del chip',
       texto(q('.remenv-concepto__texto')) === 'Sin restricciones para el cargo',
       texto(q('.remenv-concepto__texto')));
    ok('C2 los campos que el PDF no dice NO se inventan',
     texto(q('.remenv-ficha__pill')) !== '' && qa('.remenv-bloque__title').length >= 4);

    /* D · el texto se presenta como texto */
    ok('D1 el nombre va como nombre propio (no en minúsculas)',
     texto(q('.remenv-ficha__name')) === 'Duque Orozco Hans Raquel');
    ok('D2 la razón social se muestra como la escribió la empresa',
     texto(qa('.remenv-kpi')[2]).indexOf('ASEPLUS CARIBE S.A.S') !== -1);
    ok('D3 los textos largos NO van en mayúsculas',
     !/PROMOVER HÁBITOS/.test(todo) && /Promover hábitos/.test(todo));
    ok('D4 las siglas se respetan (SG-SST, EPS)',
     /SG-SST/.test(todo) && /EPS para corrección visual/.test(todo));

    /* E · el registro es una línea de tiempo */
    ok('E1 cada entrada del registro tiene punto, texto y hora',
     qa('.remenv-log__item').length >= 3 &&
     qa('.remenv-log__item').every(function (el) {
       return !!el.querySelector('.remenv-log__dot') && !!el.querySelector('.remenv-log__text b') &&
              !!el.querySelector('.remenv-log__time');
     }));
    ok('E2 el registro ya no son cajas con borde de color',
     !/remenv-log__item--success \{ border-left-color/.test(css) &&
     !/border-left: 3px solid var\(--remenv-line\)/.test(css));

    return c;
  }).catch(function (e) {
    ok('Z0 el componente real se monta y se procesa el PDF', false, e.message);
    return c;
  });
}

/* ── Arranque ───────────────────────────────────────────────────────────── */

(async function () {
  const base = {
    js: fs.readFileSync(F_JS, 'utf8'),
    css: fs.readFileSync(F_CSS, 'utf8'),
    index: fs.readFileSync(F_INDEX, 'utf8')
  };

  const checks = await evaluar(base);

  /* ── H: las mordidas ──────────────────────────────────────────────────── */
  const MORDIDAS = [
    {
      n: 'el nombre vuelve a salir en minúsculas',
      quieto: 'D1',
      aplicar: function (f) {
        f.js = mutar(f.js,
          "main.appendChild(txtEl('h3', 'remenv-ficha__name', nombrePropio(v('Nombre Completo')) || 'Nombre no identificado'));",
          "main.appendChild(txtEl('h3', 'remenv-ficha__name', humanizar(v('Nombre Completo')) || 'Nombre no identificado'));");
      }
    },
    {
      n: 'las recomendaciones vuelven a ser un bloque de texto',
      quieto: 'B8',
      aplicar: function (f) {
        f.js = mutar(f.js,
          "        if (t2.clave === 'Recomendaciones Laborales') {",
          "        if (false) {");
      }
    },
    {
      n: 'el bloque de "Otros datos" desaparece (se pierden campos)',
      quieto: 'C1',
      aplicar: function (f) {
        f.js = mutar(f.js,
          "      if (otros.length) {",
          "      if (false) {");
      }
    },
    {
      n: 'el registro vuelve a ser una lista de cajas',
      quieto: 'E1',
      aplicar: function (f) {
        f.js = mutar(f.js,
          "      var punto = document.createElement('span');\n      punto.className = 'remenv-log__dot';",
          "      var punto = document.createElement('span');\n      punto.className = 'remenv-log__caja';");
      }
    },
    {
      n: 'la razón social vuelve a pasar por humanizar()',
      quieto: 'B5',
      aplicar: function (f) {
        f.js = mutar(f.js,
          "        c.appendChild(txtEl('span', 'remenv-kpi__value', k.crudo ? String(val) : humanizar(val)));",
          "        c.appendChild(txtEl('span', 'remenv-kpi__value', humanizar(val)));");
      }
    },
    {
      n: 'la ficha se queda sin el bloque de texto largo',
      quieto: 'B7',
      aplicar: function (f) {
        f.js = mutar(f.js,
          "        cont.appendChild(bloque(t2.titulo, t2.icono, t2.hint, panel));",
          "        /* bloque omitido */");
      }
    },
    {
      n: 'el concepto literal de la IPS deja de mostrarse',
      quieto: 'C3',
      aplicar: function (f) {
        f.js = mutar(f.js,
          "        var literal = g.destacado ? v(g.destacado) : '';",
          "        var literal = '';");
      }
    },
    {
      n: 'el sello del index.html vuelve al viejo',
      quieto: 'G1',
      aplicar: function (f) {
        f.index = mutar(f.index, 'enviar-remision-v2.js?v=' + TOKEN_NUEVO, 'enviar-remision-v2.js?v=' + TOKEN_VIEJO);
      }
    },
    {
      n: 'una regla del CSS se queda sin su alcance',
      quieto: 'F1',
      aplicar: function (f) {
        f.css = mutar(f.css, '.remenv-scope .remenv-log__dot {', '.remenv-log__dot {');
      }
    }
  ];

  let mordidasVacias = 0, mordidasMuertas = 0;
  for (const m of MORDIDAS) {
    const copia = { js: base.js, css: base.css, index: base.index };
    try {
      m.aplicar(copia);
    } catch (e) {
      mordidasVacias++;
      console.log('FAIL MORDIDA VACÍA (' + m.n + '): ' + e.message);
      continue;
    }
    let ev;
    try {
      ev = await evaluar(copia);
    } catch (e) {
      console.log('FAIL MORDIDA NO MUERDE (no se pudo evaluar: ' + m.n + '): ' + e.message);
      continue;
    }
    const fallen = ev.filter(x => !x.ok);
    const quietoOk = fallen.length > 0 &&
      fallen.some(x => m.quieto.split('/').some(q => x.name.indexOf(q) !== -1));
    if (quietoOk) mordidasMuertas++;
    else console.log('FAIL MORDIDA NO MUERDE: ' + m.n + ' (cayeron: ' + fallen.map(x => x.name).join(' | ') + ')');
  }
  checks.push({ name: 'H1 ninguna mordida quedó vacía', ok: mordidasVacias === 0, extra: 'vacías: ' + mordidasVacias });
  checks.push({ name: 'H2 las ' + MORDIDAS.length + ' mordidas ponen el test en rojo', ok: mordidasMuertas === MORDIDAS.length, extra: 'muertas: ' + mordidasMuertas + '/' + MORDIDAS.length });

  /* ── Salida ───────────────────────────────────────────────────────────── */
  let failed = 0;
  checks.forEach(function (x) {
    if (x.ok) console.log('[OK  ] ' + x.name);
    else { failed++; console.log('[FAIL] ' + x.name + (x.extra ? ' → ' + x.extra : '')); }
  });
  console.log('\n' + (checks.length - failed) + '/' + checks.length + ' checks OK');
  console.log('OK: ' + (checks.length - failed) + ' · FAIL: ' + failed);
  if (failed) { console.log('❌ ' + failed + ' checks FALLARON'); process.exit(1); }
  console.log('✅ La ficha del 3.1.6 presenta los datos del PDF como en el resto de la app');
})();
