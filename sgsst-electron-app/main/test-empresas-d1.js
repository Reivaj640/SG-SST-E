'use strict';
// 📦1149 · D.1 · "CONTINÚA DONDE QUEDASTE" — la pantalla de empresas con la
// tarjeta destacada de la última sesión y la grilla de chips.
//
// QUÉ PROTEGE ESTE TEST
//
// 1. EL CONTRATO DE DATOS. La pantalla dice «Continúa donde quedaste», así que
//    el «donde quedaste» tiene que existir de verdad: una tabla en SQLite, dos
//    IPC y el preload que los expone. Un historial en el renderer (o en
//    localStorage) serviría en una sola máquina: la app es multiusuario por
//    instalación y el «donde quedaste» es de cada persona.
//
// 2. LAS DOS LÓGICAS, QUE NO SE CONFUNDEN. La destacada es RECENCIA (la última
//    sesión) y los chips son ALFABETO. Por eso la destacada no se repite entre
//    los chips. Esta parte se comprueba MONTANDO la pantalla en un DOM real
//    (jsdom): los checks de texto no ven un filtro que quitó la exclusión, y
//    esa era exactamente la clase de defecto que dejó la pantalla rota.
//
// 3. LOS CASOS BORDE DE D.5. Sin historial (primera vez): no hay destacada.
//    Con una fecha ilegible: no hay destacada (no se inventa). Con una empresa
//    retirada del roster: no hay destacada fantasma. Con más de ocho
//    empresas: ocho chips y un «Ver todas (N)». Con una empresa inactiva: no
//    se destaca, se queda como chip atenuado.
//
// 4. EL CONTRASTE, MEDIDO. El fondo es la animación Vanta, que es SIEMPRE
//    clara, y hay texto encima. Contra el punto MÁS CLARO de Vanta (#a9bcd8) el
//    blanco da 1.93:1: por eso el texto va sobre vidrio o sobre caja blanca,
//    nunca suelto. Y los colores que NO son token están medidos: el verde del
//    punto de estado (#12996f) y el gris del estado (#66707f) están escritos a
//    mano porque los tokens counterparts no alcanzan.
//
// 5. UNA SOLA CLASE DE SELECCIÓN. El chip marcaba `is-selected` y
//    selectCompany() limpia `selected`: dos clases para lo mismo, y la marca
//    se quedaba pegada. Ahora la marca es `selected`, el hook histórico.
//
// 6. LO QUE D.5 NO PIDE, DECIDIDO Y DECLARADO. La pantalla no monta un splash
//    de carga al entrar: el splash del login (`executeLoginTransition`) es
//    propio del login y la entrada a empresa nunca lo tuvo. Se deja así y se
//    anota acá: si algún día se quiere, es otra ronda.

const fs = require('fs');
const path = require('path');

const APP = path.join(__dirname, '..');
const leer = p => fs.readFileSync(p, 'utf8');

function soloCodigo(t) {
  return t
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

// ── WCAG 2.1, componiendo los rgba sobre su fondo opaco ANTES de medir ─────
function hexRgb(h) {
  if (typeof h !== 'string') return null;
  h = h.trim().replace('#', '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
}
function rgbaDe(v) {
  const m = /rgba?\(([^)]+)\)/.exec(v || '');
  if (!m) return null;
  const p = m[1].split(',').map(x => parseFloat(x.trim()));
  return { c: [p[0], p[1], p[2]], a: p.length > 3 ? p[3] : 1 };
}
function pintar(capa, fondoHex) {
  const bg = hexRgb(fondoHex);
  if (!bg || !capa) return null;
  if (typeof capa === 'string' && capa.trim().startsWith('#')) return hexRgb(capa);
  const f = rgbaDe(capa);
  if (!f) return null;
  return [0, 1, 2].map(i => Math.round(f.c[i] * f.a + bg[i] * (1 - f.a)));
}
function lum(rgb) {
  if (!rgb) return null;
  const ch = rgb.map(v => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}
function ratio(capa, fondo) {
  const L1 = lum(pintar(capa, fondo)), L2 = lum(hexRgb(fondo));
  if (L1 === null || L2 === null) return null;
  const hi = Math.max(L1, L2), lo = Math.min(L1, L2);
  return (hi + 0.05) / (lo + 0.05);
}
const hexTxt = a => (a ? '#' + a.map(c => c.toString(16).padStart(2, '0')).join('') : null);
const r2 = n => (n === null ? 'null' : n.toFixed(2) + ':1');

// El punto MÁS CLARO de la animación Vanta: es el pixel contra el que hay que
// medir, porque es donde el texto blanco tiene menos contraste.
const VANTA_CLARO = '#a9bcd8';

const fallidos = [];
const registro = [];

function cuerpoDe(css, sel) {
  const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = new RegExp('(?:^|[\\n};])[ \\t]*' + esc + '[ \\t]*\\{').exec(css);
  if (!m) return null;
  let depth = 0;
  for (let i = m.index + m[0].length - 1; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}') { depth--; if (depth === 0) return css.slice(m.index + m[0].length - m[0].indexOf(sel[0]), i + 1); }
  }
  return null;
}
function cuerpo(css, sel) {
  const b = cuerpoDe(css, sel);
  return b ? b.slice(b.indexOf('{') + 1, b.lastIndexOf('}')) : null;
}
function decl(cuerpoCss, prop) {
  if (cuerpoCss === null) return null;
  const m = new RegExp('(?:^|;)\\s*' + prop.replace(/-/g, '\\-') + '\\s*:\\s*([^;]+)').exec(cuerpoCss);
  return m ? m[1].trim() : null;
}
function tiene(css, sel, prop, valor) {
  const c = cuerpo(css, sel);
  if (c === null) return false;
  const v = decl(c, prop);
  return v !== null && v.indexOf(valor) >= 0;
}

// Los tokens por tema, LEÍDOS del archivo (no supuestos).
function tokensDe(tokens, tema) {
  const out = {};
  let bloque;
  if (tema === 'root') {
    bloque = /:root\s*\{([\s\S]*?)\n\}/.exec(tokens);
  } else {
    const re = new RegExp('\\[data-theme="' + tema + '"\\][^{]*\\{([\\s\\S]*?)\\n\\}');
    bloque = re.exec(tokens);
  }
  if (!bloque) return out;
  const re = /--([a-z0-9-]+)\s*:\s*([^;]+);/gi;
  let m;
  while ((m = re.exec(bloque[1])) !== null) out[m[1]] = m[2].trim();
  return out;
}

// ── EL DOM REAL ─────────────────────────────────────────────────────────────
// La pantalla se extrae de renderer.js y se monta en jsdom. Los checks de
// texto no ven un filtro que quitó la exclusión de la destacada, y esa era
// la clase de defecto que dejó la pantalla rota en la ronda anterior.
function extraerD1(src) {
  const ini = src.indexOf("const stack = document.createElement('div');");
  if (ini < 0) return '';
  const fin = src.indexOf('homePageDiv.appendChild(uiContainer);', ini);
  if (fin < 0) return '';
  return src.slice(ini, fin);
}

let JSDOM = null;
try { JSDOM = require('jsdom').JSDOM; } catch (e) { JSDOM = null; }

async function montarD1(src, stubs) {
  if (!JSDOM) return { ok: false, detalle: 'jsdom no esta disponible' };
  const codigo = extraerD1(src);
  if (!codigo) return { ok: false, detalle: 'no se encontro el bloque D.1 en renderer.js' };
  let dom = null;
  try {
    dom = new JSDOM('<!DOCTYPE html><html><body><div id="caja"></div></body></html>',
      { runScripts: 'outside-only', url: 'http://localhost/' });
  } catch (e) {
    return { ok: false, detalle: 'jsdom no pudo crear el DOM: ' + (e && e.message) };
  }
  const w = dom.window;
  Object.keys(stubs).forEach(k => { w[k] = stubs[k]; });
  w.uiContainer = w.document.getElementById('caja');
  try {
    // El bloque se abre con una llave porque el `} else {` que lo contenia
    // queda fuera de la extraccion: la llave de cierre ya viene en el
    // codigo y no hay que agregar otra.
    const fab = new w.Function('{' + codigo);
    fab();
  } catch (e) {
    return { ok: false, detalle: 'el bloque D.1 tiro: ' + (e && e.message) };
  }
  // El foco inicial vive en un setTimeout de 60 ms: hay que dejarlo correr.
  await new Promise(r => setTimeout(r, 140));
  return { ok: true, w: w, doc: w.document };
}

function nombresDeChips(doc) {
  return Array.prototype.map.call(doc.querySelectorAll('.kair-company-chip'), c => {
    const n = c.querySelector('.kair-company-chip__n');
    return n ? n.textContent : '';
  });
}

// ── LA EVALUACIÓN ───────────────────────────────────────────────────────────
async function evaluar(F) {
  const c = { n: 0, f: 0 };
  const chk = (cond, nombre, detalle) => {
    c.n++;
    registro.push({ n: nombre, c: !!cond });
    if (!cond) { c.f++; fallidos.push(nombre + (detalle ? ' :: ' + detalle : '')); }
  };

  // ── 1 · EL CONTRATO DE DATOS ─────────────────────────────────────────────
  chk(/CREATE TABLE IF NOT EXISTS company_sessions/.test(F.main),
    'main.js crea la tabla company_sessions');
  chk(/user_email TEXT NOT NULL/.test(F.main) && /company_key TEXT NOT NULL/.test(F.main) &&
      /last_used_at TEXT NOT NULL/.test(F.main),
    'la tabla guarda el usuario, la empresa y la fecha');
  chk(/PRIMARY KEY \(user_email, company_key\)/.test(F.main),
    'la tabla tiene PRIMARY KEY (user_email, company_key): una fila por persona y empresa');
  chk(/ipcMain\.handle\('company-sessions-list-v1'/.test(F.main),
    'existe el IPC que lista el historial');
  chk(/WHERE user_email = \?/.test(F.main),
    'el historial se filtra por usuario: el «donde quedaste» es de cada persona');
  chk(/ORDER BY last_used_at DESC/.test(F.main),
    'el historial viene ordenado por recencia');
  chk(/String\(sessionCheck\.user\.email \|\| ''\)\.toLowerCase\(\)/.test(F.main),
    'el correo se normaliza a minusculas antes de consultar');
  chk(/ipcMain\.handle\('company-session-touch-v1'/.test(F.main),
    'existe el IPC que marca el ingreso');
  chk(/ON CONFLICT\(user_email, company_key\) DO UPDATE SET last_used_at = excluded\.last_used_at/.test(F.main),
    'marcar el ingreso actualiza la fila si ya existe');
  chk(/new Date\(\)\.toISOString\(\)/.test(F.main),
    'la marca del ingreso se guarda en ISO: es lo que se vuelve a leer');
  chk(/companySessionsListV1: \(payload\) => ipcRenderer\.invoke\('company-sessions-list-v1'/.test(F.preload),
    'el preload expone la lectura del historial');
  chk(/companySessionTouchV1: \(payload\) => ipcRenderer\.invoke\('company-session-touch-v1'/.test(F.preload),
    'el preload expone la marca del ingreso');

  // ── 2 · EL RENDERER: EL HISTORIAL Y LA MARCA ─────────────────────────────
  chk(/await window\.electronAPI\.companySessionsListV1\(\{ token: authToken \}\)/.test(F.rend),
    'la pantalla lee el historial al abrirse');
  chk(/ultimaSesionPorEmpresa\[s\.company_key\] = s\.last_used_at;/.test(F.rend),
    'el historial se guarda por empresa');
  chk(/window\.electronAPI\.companySessionTouchV1\(\{ token: authToken, company_key: companyName \}\)/.test(F.rend),
    'entrar a una empresa marca el ingreso');
  chk(/if \(buttonElement\) buttonElement\.classList\.add\('selected'\)/.test(F.rend),
    'el botón puede venir nulo (el ingreso con Enter no tiene botón)');
  chk(!/is-selected/.test(F.rend),
    'no queda la clase is-selected: la marca es una sola (selected)');
  chk(/className = 'kair-company-featured company-select-button'/.test(F.rend),
    'la tarjeta destacada lleva el hook que limpia la marca');

  // ── 3 · EL DOM REAL: LAS DOS LÓGICAS ──────────────────────────────────────
  const llamado = [];
  const stubsBase = function (empresas, historial) {
    return {
      dynamicCompanies: empresas,
      ultimaSesionPorEmpresa: historial,
      COMPANY_LOGOS: { Alfa: 'assets/alfa.png' },
      selectCompany: function (nombre, btn) { llamado.push({ nombre: nombre, btn: btn }); }
    };
  };

  // 3.a · con historial: la destacada es la última sesión y NO está entre los chips
  llamado.length = 0;
  const A = await montarD1(F.rend, stubsBase(['Zeta', 'Alfa', 'Media'], { Media: '2026-12-02T10:00:00.000Z' }));
  chk(A.ok, 'la pantalla se monta en el DOM', A.detalle || '');
  if (A.ok) {
    const doc = A.doc;
    const feat = doc.querySelector('#kair-company-featured');
    chk(!!feat, 'con historial hay tarjeta destacada');
    if (feat) {
      const nom = feat.querySelector('.kair-company-featured__name');
      chk(nom && nom.textContent === 'Media', 'la destacada es la empresa de la última sesión', nom ? nom.textContent : 'sin nombre');
      chk(feat.getAttribute('tabindex') === '-1', 'la destacada es alcanzable por teclado (tabindex -1)');
      chk(doc.activeElement === feat, 'el foco inicial vive en la destacada');
      const cta = feat.querySelector('.kair-company-featured__cta');
      chk(!!cta && /Continuar/.test(cta.textContent), 'la destacada ofrece el CTA Continuar');
      chk(!!cta && cta.querySelector('.kair-company-kbd'), 'el CTA muestra el atajo de teclado');
      const meta = feat.querySelector('.kair-company-featured__meta');
      chk(!!meta && !!meta.querySelector('.kair-company-dot'), 'la meta de la destacada lleva el punto de estado');
    }
    const chips = nombresDeChips(doc);
    chk(chips.join(',') === 'Alfa,Zeta',
      'los chips son alfabéticos y NO repiten la destacada', chips.join(','));
    const grid = doc.querySelector('#company-selection');
    chk(!!grid && grid.getAttribute('role') === 'group', 'la grilla es un grupo');
    chk(!!grid && grid.getAttribute('aria-label') === 'Empresas', 'la grilla se anuncia como «Empresas»');
    const etiq = doc.querySelector('.kair-company-label');
    chk(!!etiq && /Todas las empresas · 3/.test(etiq.textContent),
      'el rótulo cuenta TODAS las empresas, no solo las de la grilla', etiq ? etiq.textContent : '');
    const live = doc.querySelector('.kair-company-live');
    chk(!!live && live.getAttribute('aria-live') === 'polite', 'la región viva está en modo polite');
    const chipAlfa = doc.querySelectorAll('.kair-company-chip')[0];
    chk(!!chipAlfa && chipAlfa.tagName === 'BUTTON', 'los chips son botones reales');
    chk(!!chipAlfa && !!chipAlfa.querySelector('.kair-company-chip__av img'),
      'el avatar usa el logo de la empresa cuando lo hay');
    const chipZeta = doc.querySelectorAll('.kair-company-chip')[1];
    chk(!!chipZeta && /Z/.test(chipZeta.querySelector('.kair-company-chip__av').textContent),
      'sin logo, el avatar es la inicial');

    // 3.b · el clic en un chip marca y avisa
    if (chipAlfa) {
      chipAlfa.dispatchEvent(new A.w.MouseEvent('click', { bubbles: true }));
      chk(chipAlfa.classList.contains('selected'), 'el chip marcado queda con la clase selected');
      chk(llamado.length === 1 && llamado[0].nombre === 'Alfa',
        'el clic en el chip entra a esa empresa', JSON.stringify(llamado));
      chk(!!live && /Empresa seleccionada: Alfa/.test(live.textContent),
        'la región viva anuncia «Empresa seleccionada: X»', live ? live.textContent : '');
    }

    // 3.c · Enter global: entra a la destacada, y NO duplica cuando el foco
    //       está en un botón (los botones ya responden solos a Enter).
    llamado.length = 0;
    const stack = doc.querySelector('.kair-company-stack');
    if (stack) {
      stack.dispatchEvent(new A.w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      chk(llamado.length === 1 && llamado[0].nombre === 'Media',
        'Enter con la pantalla abierta entra a la destacada', JSON.stringify(llamado));
    }
    llamado.length = 0;
    if (chipZeta) {
      chipZeta.dispatchEvent(new A.w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      chk(llamado.length === 0,
        'Enter sobre un botón no dispara el atajo global otra vez (el ingreso se contaria dos veces)',
        JSON.stringify(llamado));
    }
  }

  // 3.d · primera vez (sin historial): no hay destacada y están todas las empresas
  const B = await montarD1(F.rend, stubsBase(['Zeta', 'Alfa', 'Media'], {}));
  chk(B.ok, 'la pantalla se monta sin historial', B.detalle || '');
  if (B.ok) {
    chk(!B.doc.querySelector('#kair-company-featured'),
      'sin historial NO hay tarjeta destacada: no se inventa una');
    chk(nombresDeChips(B.doc).join(',') === 'Alfa,Media,Zeta',
      'sin historial el roster completo va en los chips', nombresDeChips(B.doc).join(','));
  }

  // 3.e · una fecha ilegible no es una sesión
  const C = await montarD1(F.rend, stubsBase(['Alfa', 'Zeta'], { Alfa: 'no-es-fecha', Zeta: '2026-12-01T00:00:00.000Z' }));
  chk(C.ok, 'la pantalla se monta con una fecha ilegible', C.detalle || '');
  if (C.ok) {
    const nom = C.doc.querySelector('.kair-company-featured__name');
    chk(!!nom && nom.textContent === 'Zeta',
      'una fecha ilegible no gana la recencia: la destacada es la empresa con fecha real',
      nom ? nom.textContent : 'sin destacada');
  }

  // 3.f · empresa retirada del roster: no hay destacada fantasma
  const D = await montarD1(F.rend, stubsBase(['Alfa'], { Alfa: '2026-12-02T10:00:00.000Z', Fantasma: '2026-12-03T10:00:00.000Z' }));
  chk(D.ok, 'la pantalla se monta con una empresa retirada del roster', D.detalle || '');
  if (D.ok) {
    const nom = D.doc.querySelector('.kair-company-featured__name');
    chk(!!nom && nom.textContent === 'Alfa',
      'una empresa que ya no está en el roster no deja una destacada fantasma',
      nom ? nom.textContent : 'sin destacada');
  }

  // 3.g · roster grande: ocho chips y un «Ver todas (N)»
  const muchas = ['E01', 'E02', 'E03', 'E04', 'E05', 'E06', 'E07', 'E08', 'E09', 'E10'];
  const E = await montarD1(F.rend, stubsBase(muchas, {}));
  chk(E.ok, 'la pantalla se monta con diez empresas', E.detalle || '');
  if (E.ok) {
    chk(nombresDeChips(E.doc).length === 8,
      'con más de ocho empresas los chips muestran las primeras ocho', String(nombresDeChips(E.doc).length));
    const mas = E.doc.querySelector('.kair-company-more');
    chk(!!mas && /Ver todas \(10\)/.test(mas.textContent),
      'el control de recorte dice cuántas hay', mas ? mas.textContent : 'no existe');
    if (mas) {
      mas.dispatchEvent(new E.w.MouseEvent('click', { bubbles: true }));
      chk(nombresDeChips(E.doc).length === 10,
        '«Ver todas» despliega el roster completo', String(nombresDeChips(E.doc).length));
    }
  }

  // 3.h · la empresa inactiva: no se destaca y queda como chip atenuado.
  //       HOY no hay fuente de datos para el estado, así que el caso se
  //       comprueba sobre una copia con la lista de inactivas puesta.
  const inactivas = F.rend.split('const empresasInactivas = [];').join("const empresasInactivas = ['Alfa'];");
  const G = await montarD1(inactivas, stubsBase(['Zeta', 'Alfa', 'Media'], { Alfa: '2026-12-02T10:00:00.000Z', Media: '2026-12-01T10:00:00.000Z' }));
  chk(G.ok, 'la pantalla se monta con una empresa inactiva', G.detalle || '');
  if (G.ok) {
    const feat = G.doc.querySelector('#kair-company-featured');
    const nom = feat ? feat.querySelector('.kair-company-featured__name') : null;
    chk(!!nom && nom.textContent === 'Media',
      'una empresa inactiva nunca se destaca: la destacada pasa a la activa más reciente',
      nom ? nom.textContent : 'sin destacada');
    const chipInactiva = Array.prototype.find.call(G.doc.querySelectorAll('.kair-company-chip'),
      c => { const n = c.querySelector('.kair-company-chip__n'); return n && n.textContent === 'Alfa'; });
    chk(!!chipInactiva, 'la empresa inactiva sigue visible como chip');
    if (chipInactiva) {
      const s = chipInactiva.querySelector('.kair-company-chip__s');
      chk(!!s && /Inactiva/.test(s.textContent), 'el chip inactivo dice Inactiva', s ? s.textContent : '');
      chk(chipInactiva.classList.contains('is-off'), 'el chip inactivo lleva la marca is-off');
      const dot = chipInactiva.querySelector('.kair-company-dot');
      chk(!!dot && dot.classList.contains('is-off'), 'el punto de estado del inactivo va en slate');
    }
  }

  // ── 4 · EL CSS: EL DIALECTO PREMIUM Y LAS MEDIDAS ─────────────────────────
  // El ALCANCE de los checks de tema: el bloque de la pantalla (desde
  // `.kair-company-select{`). Antes del 893 hay reglas de otra cosa que si
  // usan `[data-theme="dark"]` y tienen su propio motivo.
  const iPantalla = F.premium.indexOf('.kair-company-select{');
  const codigoPantalla = iPantalla >= 0 ? soloCodigo(F.premium.slice(iPantalla)) : '';
  const codigo = soloCodigo(F.premium);
  const tRoot = tokensDe(F.tokens, 'root');
  const tDark = tokensDe(F.tokens, 'dark');
  const tLeg = tokensDe(F.tokens, 'dark-legacy');
  const tPorTema = { light: tRoot, dark: tDark, legacy: tLeg };

  chk(cuerpo(codigo, '.kair-company-featured') !== null, 'la tarjeta destacada está en el premium');
  chk(cuerpo(codigo, '.kair-company-chip') !== null, 'el chip está en el premium');
  chk(cuerpo(codigo, '.kair-company-grid') !== null, 'la grilla está en el premium');
  chk(cuerpo(codigo, '.kair-company-label') !== null, 'el rótulo está en el premium');
  chk(cuerpo(codigo, '.kair-company-live') !== null, 'la región viva está en el premium');

  // La medida es la de la propuesta (D.4).
  chk(decl(cuerpo(codigo, '.kair-company-featured'), 'border-radius') === '18px',
    'la destacada usa el radio 18px de la propuesta', String(decl(cuerpo(codigo, '.kair-company-featured'), 'border-radius')));
  chk(decl(cuerpo(codigo, '.kair-company-chip'), 'border-radius') === '14px',
    'el chip usa el radio 14px de la propuesta', String(decl(cuerpo(codigo, '.kair-company-chip'), 'border-radius')));
  chk(decl(cuerpo(codigo, '.kair-company-featured__avatar'), 'width') === '56px',
    'el avatar de la destacada mide 56px');
  chk(decl(cuerpo(codigo, '.kair-company-chip__av'), 'width') === '34px',
    'el avatar del chip mide 34px');
  chk(decl(cuerpo(codigo, '.kair-company-featured__cta'), 'height') === '40px',
    'el CTA mide 40px de alto');
  chk(tiene(codigo, '.kair-company-grid', 'grid-template-columns', 'minmax(250px'),
    'la grilla usa la rejilla de la propuesta (minmax 250px)');
  chk(tiene(codigo, '.kair-company-grid', 'gap', '10px'), 'el gap de la grilla es 10px');
  chk(decl(cuerpo(codigo, '.kair-company-stack'), 'gap') === '10px',
    'el stack separa con 10px');
  chk(decl(cuerpo(codigo, '.kair-company-label'), 'margin-top') === '12px',
    'el rótulo abre 22px desde la destacada (10 del stack + 12)',
    String(decl(cuerpo(codigo, '.kair-company-label'), 'margin-top')));

  // El texto y las cajas van por token: así los tres temas quedan cubiertos
  // con una sola regla.
  chk(decl(cuerpo(codigo, '.kair-company-featured__name'), 'color') === 'var(--kair-ink,#14213D)',
    'el nombre de la destacada va por --kair-ink', String(decl(cuerpo(codigo, '.kair-company-featured__name'), 'color')));
  chk(decl(cuerpo(codigo, '.kair-company-chip__n'), 'color') === 'var(--kair-ink,#14213D)',
    'el nombre del chip va por --kair-ink', String(decl(cuerpo(codigo, '.kair-company-chip__n'), 'color')));
  chk(decl(cuerpo(codigo, '.kair-company-featured'), 'background') === 'var(--kair-card,#FFFFFF)',
    'la caja de la destacada va por --kair-card', String(decl(cuerpo(codigo, '.kair-company-featured'), 'background')));
  chk(decl(cuerpo(codigo, '.kair-company-chip'), 'background') === 'var(--kair-card,#FFFFFF)',
    'la caja del chip va por --kair-card', String(decl(cuerpo(codigo, '.kair-company-chip'), 'background')));
  chk(/var\(--kcs-shadow\)/.test(decl(cuerpo(codigo, '.kair-company-featured'), 'box-shadow') || ''),
    'la destacada se apoya en la sombra del componente');
  chk(/var\(--kcs-shadow\)/.test(decl(cuerpo(codigo, '.kair-company-chip'), 'box-shadow') || ''),
    'el chip se apoya en la sombra del componente');
  chk(/var\(--kair-font-display/.test(decl(cuerpo(codigo, '.kair-company-featured__name'), 'font-family') || ''),
    'el nombre usa la fuente de display');
  chk(/var\(--kair-transition/.test(decl(cuerpo(codigo, '.kair-company-featured'), 'transition') || ''),
    'la destacada transiciona con el token de movimiento');

  // ── 5 · EL CONTRASTE, MEDIDO ──────────────────────────────────────────────
  // 5.a · el rótulo. La maqueta lo ponía como texto suelto sobre Vanta: eso
  // da 1.93:1 y no pasa ni como texto grande. Va sobre vidrio, y el vidrio
  // compuesto con el punto más claro de Vanta es lo que se mide.
  const panelCuerpo = cuerpo(codigo, '.kair-company-select__panel');
  const panelFondo = decl(panelCuerpo, 'background');
  const vantaBajoPanel = hexTxt(pintar(panelFondo, VANTA_CLARO));
  const rotuloFondo = decl(cuerpo(codigo, '.kair-company-label'), 'background');
  chk(rotuloFondo !== null, 'el rótulo declara su fondo: no es texto suelto sobre Vanta', String(rotuloFondo));
  const vantaBajoRotulo = hexTxt(pintar(rotuloFondo, VANTA_CLARO));
  const rRotulo = ratio(decl(cuerpo(codigo, '.kair-company-label'), 'color'), vantaBajoRotulo);
  chk(rRotulo !== null && rRotulo >= 4.5,
    'el rótulo se lee contra Vanta compuesto con su vidrio', r2(rRotulo) + ' (min 4.5)');
  const directoBlanco = ratio('#ffffff', VANTA_CLARO);
  chk(directoBlanco !== null && directoBlanco < 4.5,
    'el blanco directo sobre Vanta NO alcanzaria (por eso el rótulo va sobre vidrio)', r2(directoBlanco));

  // 5.b · el punto de estado. Es un elemento gráfico: necesita 3:1, no 4.5:1.
  const dotClaro = decl(cuerpo(codigo, '.kair-company-dot'), 'background');
  chk(dotClaro === '#12996F',
    'el punto de estado en claro es el verde medido, no --kair-green (2.54:1, no alcanza)',
    String(dotClaro));
  const rDot = ratio(dotClaro, '#FFFFFF');
  chk(rDot !== null && rDot >= 3, 'el punto de estado da 3:1 contra su caja', r2(rDot) + ' (min 3)');
  const dotOscuro = decl(cuerpo(codigo, '[data-theme^="dark"] .kair-company-dot'), 'background');
  chk(dotOscuro !== null && /var\(--kair-green/.test(dotOscuro),
    'el punto de estado en oscuro va por --kair-green', String(dotOscuro));
  const rDotOscuro = ratio(dotOscuro ? (tDark['kair-green'] || '#4ade9e') : null, tDark['kair-card']);
  chk(rDotOscuro !== null && rDotOscuro >= 3, 'el punto de estado en oscuro da 3:1', r2(rDotOscuro) + ' (min 3)');

  // 5.c · el texto del estado.
  const estadoClaro = decl(cuerpo(codigo, '.kair-company-chip__s'), 'color');
  chk(estadoClaro === '#66707f',
    'el estado en claro es el gris medido, NO --kair-muted (3.98:1, no alcanza)', String(estadoClaro));
  const rEstado = ratio(estadoClaro, '#FFFFFF');
  chk(rEstado !== null && rEstado >= 4.5, 'el estado da 4.5:1 contra su caja', r2(rEstado) + ' (min 4.5)');
  const estadoOscuro = decl(cuerpo(codigo, '[data-theme^="dark"] .kair-company-chip__s'), 'color');
  chk(estadoOscuro !== null && /var\(--kair-muted/.test(estadoOscuro),
    'el estado tiene contraparte oscura por token', String(estadoOscuro));

  // 5.d · los tres temas: el nombre de la tarjeta y del chip se leen.
  for (const tema of ['light', 'dark', 'legacy']) {
    const t = tPorTema[tema];
    const card = t['kair-card'];
    const ink = t['kair-ink'];
    const muted = t['kair-muted'];
    chk(!!card && !!ink && !!muted, 'el tema ' + tema + ' define card, ink y muted');
    if (!card || !ink || !muted) continue;
    const rNombre = ratio(ink, card);
    chk(rNombre >= 4.5, 'contraste del nombre en ' + tema + ': ' + ink + ' sobre ' + card, r2(rNombre));
    const colEstado = tema === 'light' ? estadoClaro : muted;
    const rEstadoTema = ratio(colEstado, card);
    chk(rEstadoTema >= 4.5, 'contraste del estado en ' + tema + ': ' + colEstado + ' sobre ' + card, r2(rEstadoTema));
  }

  // 5.e · el CTA y el check: el azul del premium con texto encima.
  const ctaFondo = decl(cuerpo(codigo, '.kair-company-featured__cta'), 'background');
  const ctaColor = decl(cuerpo(codigo, '.kair-company-featured__cta'), 'color');
  chk(ctaFondo === 'var(--kair-blue,#2057B8)' && ctaColor === '#fff',
    'el CTA es azul con texto blanco', ctaFondo + ' / ' + ctaColor);
  const rCta = ratio(ctaColor, '#2057b8');
  chk(rCta !== null && rCta >= 4.5, 'el texto del CTA se lee sobre su azul', r2(rCta) + ' (min 4.5)');
  const checkOscuro = decl(cuerpo(codigo, '[data-theme^="dark"] .kair-company-check'), 'color');
  chk(checkOscuro !== null && checkOscuro !== '#fff',
    'en oscuro el check NO es blanco sobre azul claro (2.6:1, no pasa)', String(checkOscuro));
  const rCheckOscuro = ratio(checkOscuro, tDark['kair-blue']);
  chk(rCheckOscuro !== null && rCheckOscuro >= 4.5, 'el check se lee en oscuro', r2(rCheckOscuro) + ' (min 4.5)');

  // ── 6 · LA CLASE DE SELECCIÓN Y LOS OSCUROS ───────────────────────────────
  chk(cuerpo(codigo, '.kair-company-chip.selected') !== null, 'el chip seleccionado tiene su regla');
  chk(!/is-selected/.test(F.premium), 'no queda la clase is-selected en el CSS');
  chk(!/is-selected/.test(F.rend), 'no queda la clase is-selected en el renderer');
  chk(/\[data-theme\^="dark"\]/.test(codigoPantalla), 'el bloque usa [data-theme^="dark"]');
  const selectores = codigoPantalla.split('\n').filter(l => l.indexOf('[data-theme') >= 0);
  chk(selectores.every(l => l.indexOf('[data-theme="dark"]') < 0),
    'ninguna regla de la pantalla usa [data-theme="dark"] a secas (el oscuro manual es dark-legacy y no es alias)',
    selectores.filter(l => l.indexOf('[data-theme="dark"]') >= 0).join(' | '));
  chk((codigoPantalla.match(/!important/g) || []).length === 0, 'el bloque de la pantalla no usa !important');

  // ── 7 · EL SELLO Y LOS CARACTERES PROHIBIDOS ──────────────────────────────
  // 📦1178 · El sello del premium y el del renderer suben juntos (los dos
  // archivos cambiaron en la misma ronda).
  chk(/shared\/kair-premium\.css\?v=20261210-empresas-d2/.test(F.idx),
    'index.html lleva el sello nuevo del premium (sin el, Electron sirve el CSS viejo del cache)');
  chk(/renderer\.js\?v=20261210-empresas-d2/.test(F.idx),
    'el renderer tambien se pide con su sello nuevo');
  chk(/shared\/kair-premium\.css\?v=20261202-empresas-d1/.test(F.idx) === false,
    'el sello anterior se retiró');
  const todos = F.premium + F.rend + F.main + F.preload + F.idx;
  chk(todos.indexOf('\uFFFD') < 0, 'ninguno de los archivos escritos trae U+FFFD');
  chk(!/[\u4e00-\u9fff\u3040-\u30ff\u0400-\u04ff\uac00-\ud7af]/.test(todos),
    'ninguno de los archivos escritos trae CJK, cirilico o hangul');

  return c;
}

const F0 = {
  premium: leer(path.join(APP, 'shared/kair-premium.css')),
  tokens: leer(path.join(APP, 'shared/kair-design-tokens.css')),
  rend: leer(path.join(APP, 'renderer.js')),
  main: leer(path.join(APP, 'main.js')),
  preload: leer(path.join(APP, 'preload.js')),
  idx: leer(path.join(APP, 'index.html'))
};
const clonar = f => ({
  premium: f.premium, tokens: f.tokens, rend: f.rend,
  main: f.main, preload: f.preload, idx: f.idx
});

// ── MORDIDAS: cada mutación tiene que hacer FALLAR al menos un check ───────
const MUT = [
  ['la tabla del historial pierde su PRIMARY KEY',
    f => { f.main = f.main.split('PRIMARY KEY (user_email, company_key)').join('UNIQUE (user_email)'); }],
  ['la tabla del historial se queda sin la fecha',
    f => { f.main = f.main.split('last_used_at TEXT NOT NULL,').join(''); }],
  ['el historial deja de filtrarse por usuario',
    f => { f.main = f.main.split('WHERE user_email = ?').join('WHERE 1 = 1'); }],
  ['el historial deja de venir ordenado por recencia',
    f => { f.main = f.main.split('ORDER BY last_used_at DESC').join(''); }],
  ['el correo deja de normalizarse a minusculas',
    f => { f.main = f.main.split("String(sessionCheck.user.email || '').toLowerCase()").join("String(sessionCheck.user.email || '')"); }],
  ['marcar el ingreso deja de actualizar la fila existente',
    f => { f.main = f.main.split('ON CONFLICT(user_email, company_key) DO UPDATE SET last_used_at = excluded.last_used_at').join('ON CONFLICT(user_email, company_key) DO NOTHING'); }],
  ['el preload deja de exponer la marca del ingreso',
    f => { f.preload = f.preload.split("companySessionTouchV1: (payload) => ipcRenderer.invoke('company-session-touch-v1', payload),").join(''); }],
  ['la pantalla deja de leer el historial',
    f => { f.rend = f.rend.split('await window.electronAPI.companySessionsListV1({ token: authToken })').join('await Promise.resolve({ success: false })'); }],
  ['la destacada vuelve a repetirse entre los chips',
    f => { f.rend = f.rend.split('return nombre !== destacada;').join('return true;'); }],
  ['los chips dejan de ir por alfabeto',
    f => { f.rend = f.rend.split("return String(a).localeCompare(String(b), 'es');").join('return 0;'); }],
  ['el tope de ocho chips desaparece',
    f => { f.rend = f.rend.split('const MAX_CHIPS = 8;').join('const MAX_CHIPS = 100;'); }],
  ['la fecha ilegible vuelve a ganar la recencia',
    f => { f.rend = f.rend.split('if (isNaN(new Date(iso).getTime())) return;').join(''); }],
  ['la empresa retirada del roster deja una destacada fantasma',
    f => { f.rend = f.rend.split('if (roster.indexOf(clave) === -1) return;').join(''); }],
  ['el chip vuelve a marcar con is-selected',
    f => { f.rend = f.rend.split("chip.classList.add('selected');").join("chip.classList.add('is-selected');"); }],
  ['la región viva pierde el modo polite',
    f => { f.rend = f.rend.split("live.setAttribute('aria-live', 'polite');").join(''); }],
  ['el atajo global de Enter dispara también sobre un botón',
    f => { f.rend = f.rend.split("if (ev.target && ev.target.tagName === 'BUTTON') return;").join(''); }],
  ['la destacada pierde el foco inicial',
    f => { f.rend = f.rend.split("card.setAttribute('tabindex', '-1');").join(''); }],
  ['la meta de la destacada pierde el punto de estado',
    f => { f.rend = f.rend.split("metaDot.className = 'kair-company-dot';").join("metaDot.className = 'nada';"); }],
  ['la tarjeta destacada pierde la sombra del componente',
    f => { f.premium = f.premium.split('background:var(--kair-card,#FFFFFF);box-shadow:var(--kcs-shadow);cursor:pointer;').join('background:var(--kair-card,#FFFFFF);box-shadow:none;cursor:pointer;'); }],
  ['el punto de estado vuelve a --kair-green, que no alcanza',
    f => { f.premium = f.premium.split('.kair-company-dot{width:6px;height:6px;border-radius:50%;flex:none;background:#12996F}').join('.kair-company-dot{width:6px;height:6px;border-radius:50%;flex:none;background:var(--kair-green,#1bb888)}'); }],
  ['el texto del estado vuelve a --kair-muted, que no alcanza',
    f => { f.premium = f.premium.split('.kair-company-chip__s{margin-top:2px;display:flex;align-items:center;gap:6px;font-size:10.5px;font-weight:600;color:#66707f}').join('.kair-company-chip__s{margin-top:2px;display:flex;align-items:center;gap:6px;font-size:10.5px;font-weight:600;color:var(--kair-muted,#748096)}'); }],
  ['el rótulo vuelve a ser texto suelto sobre Vanta',
    f => { f.premium = f.premium.split('background:rgba(13,21,38,.62);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,.10);font-size:10.5px').join('font-size:10.5px'); }],
  ['se usa [data-theme="dark"] a secas',
    f => { f.premium = f.premium.split('[data-theme^="dark"] .kair-company-dot{').join('[data-theme="dark"] .kair-company-dot{'); }],
  ['la destacada pierde el radio de la propuesta',
    f => { f.premium = f.premium.split('.kair-company-featured{display:flex;align-items:center;gap:16px;width:100%;text-align:left;padding:18px;border-radius:18px;').join('.kair-company-featured{display:flex;align-items:center;gap:16px;width:100%;text-align:left;padding:18px;border-radius:20px;'); }],
  ['aparece un !important en el bloque',
    f => { f.premium = f.premium.split('.kair-company-chip.selected{border-color:var(--kair-blue,#2057B8);').join('.kair-company-chip.selected{border-color:var(--kair-blue,#2057B8) !important;'); }],
  ['el sello del premium no cambia en index.html',
    f => { f.idx = f.idx.split('?v=20261210-empresas-d2').join('?v=20261128-panel-cards'); }]
];

async function main() {
  const checks = [];
  let mutDetectadas = 0, mutVacias = 0;

  for (const [nombre, aplicar] of MUT) {
    const F = clonar(F0);
    try { aplicar(F); } catch (e) { console.log('FAIL MUTANTE LANZO ' + nombre + ': ' + e.message); mutVacias++; continue; }
    if (JSON.stringify(F) === JSON.stringify(F0)) { mutVacias++; console.log('FAIL MUTANTE VACIO ' + nombre); continue; }
    fallidos.length = 0;
    registro.length = 0;
    const r = await evaluar(F);
    if (r.f > 0) mutDetectadas++;
    else console.log('FAIL MUTANTE NO DETECTADO ' + nombre);
  }
  checks.push({ n: 'mutaciones: ' + mutDetectadas + '/' + MUT.length + ' detectadas', c: mutDetectadas === MUT.length });
  checks.push({ n: 'mutaciones vacias: ' + mutVacias, c: mutVacias === 0 });

  fallidos.length = 0;
  registro.length = 0;
  const base = await evaluar(F0);
  for (const r of registro) checks.push({ n: r.n, c: r.c });
  checks.push({ n: 'checks base: ' + (base.n - base.f) + '/' + base.n, c: base.f === 0 });

  const bad = checks.filter(c => !c.c);
  if (process.env.VERBOSO) {
    checks.forEach(c => console.log((c.c ? '  ok  ' : ' FALLA') + ' ' + c.n));
    if (fallidos.length) { console.log('\nDetalle:'); fallidos.forEach(f => console.log('  - ' + f)); }
  }
  console.log((checks.length - bad.length) + '/' + checks.length + ' OK');
  process.exit(bad.length === 0 ? 0 : 1);
}

main();
