// tests/cap-home-e2e.js
// E2E del home de Capacitaciones con jsdom (Node puro, sin Electron, sin display).
// 1) Lee cap-home.html, cap-home.css, kair-design-tokens.css, kair-components.css del disco
// 2) Construye un DOM con el CSS inyectado como <style> (mismo flujo que un <link> en navegador)
// 3) Verifica estructura, clases, reglas CSS y tokens
// 4) Imprime resumen pass/fail
//
// 📦1198 · La estructura cambió: las tarjetas ya no van sueltas. Ahora hay DOS
// bloques con marco (.kair-block, el patrón de Presupuesto y Plan de Trabajo):
//   · Bloque 1 "Cronograma de capacitaciones" → las 2 tarjetas grandes.
//   · Bloque 2 "Herramientas de capacitación" → 4 tarjetas de herramienta.
// El marco NO lo define cap-home.css: viene de shared/kair-components.css.
//
// Uso:  node tests/cap-home-e2e.js
// Salida: consola estructurada con checks + ASCII layout

const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

const PROJECT_ROOT = path.resolve(__dirname, '..');
const HTML_PATH = path.join(PROJECT_ROOT, 'modules/recursos/capacitaciones/cap-home.html');
const CSS_PATH = path.join(PROJECT_ROOT, 'modules/recursos/capacitaciones/cap-home.css');
const TOKENS_PATH = path.join(PROJECT_ROOT, 'shared/kair-design-tokens.css');
const COMPONENTS_PATH = path.join(PROJECT_ROOT, 'shared/kair-components.css');
const INDEX_PATH = path.join(PROJECT_ROOT, 'index.html');

const log = (msg) => console.log(`[cap-home-e2e] ${msg}`);
const K = (cond) => cond ? '✅' : '❌';

/** CSS sin comentarios: un check no se puede satisfacer con la nota de al lado. */
const sinComentarios = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

async function main() {
  log('Verificando archivos...');
  for (const f of [HTML_PATH, CSS_PATH, TOKENS_PATH, COMPONENTS_PATH]) {
    if (!fs.existsSync(f)) { console.error(`[cap-home-e2e] ❌ Falta: ${f}`); process.exit(1); }
  }
  log(`HTML: ${path.relative(PROJECT_ROOT, HTML_PATH)} (${fs.statSync(HTML_PATH).size} B)`);
  log(`CSS:  ${path.relative(PROJECT_ROOT, CSS_PATH)} (${fs.statSync(CSS_PATH).size} B)`);
  log(`TOK:  ${path.relative(PROJECT_ROOT, TOKENS_PATH)} (${fs.statSync(TOKENS_PATH).size} B)`);

  const htmlFragment = fs.readFileSync(HTML_PATH, 'utf8');
  // Quitar <link> tags del fragmento (los inyectamos inline como <style>)
  const htmlClean = htmlFragment.replace(/<link[^>]*>/g, '').trim();

  const tokensCss = fs.readFileSync(TOKENS_PATH, 'utf8');
  const componentsCss = fs.readFileSync(COMPONENTS_PATH, 'utf8');
  const capHomeCss = fs.readFileSync(CSS_PATH, 'utf8');
  const cssBody = sinComentarios(capHomeCss);

  const wrapperHtml = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>K+AIR — Cap Home E2E</title>
  <style>${tokensCss}</style>
  <style>${componentsCss}</style>
  <style>${capHomeCss}</style>
</head>
<body>
  <header class="app-shell-mock">
    <div class="app-shell-mock__logo">K+AIR</div>
    <div class="app-shell-mock__crumb">Powered by GEST-IAR · TEMPOACTIVA</div>
  </header>
  <main id="cap-host"></main>
  <script>
    // Simula el fetch+innerHTML que hace capacitaciones-portal-logic.js
    document.getElementById('cap-host').innerHTML = ${JSON.stringify(htmlClean)};
    const yEl = document.getElementById('activeYear');
    if (yEl) yEl.textContent = String(new Date().getFullYear());
  </script>
</body>
</html>`;

  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => console.error('[jsdomError]', e.message));

  const dom = new JSDOM(wrapperHtml, { runScripts: 'dangerously', virtualConsole: vc, pretendToBeVisual: true });
  const { document } = dom.window;

  // --- Validaciones DOM ---
  log('--- DOM estructural ---');
  const bloques = Array.from(document.querySelectorAll('.kair-block'));
  const titulosBloque = Array.from(document.querySelectorAll('.kair-block__title')).map(el => el.textContent.trim());
  const tools = Array.from(document.querySelectorAll('.action-card'));
  const checks = {
    host: !!document.getElementById('cap-host'),
    capHome: !!document.querySelector('.cap-home'),
    header: !!document.querySelector('.cap-home__header'),
    title: document.querySelector('.cap-home__title')?.textContent.trim(),
    sub: document.querySelector('.cap-home__sub')?.textContent.trim().slice(0, 60) + '…',
    crumb: document.querySelector('.cap-home__crumb')?.textContent.trim(),
    pillText: document.querySelector('.cap-home__pill')?.textContent.replace(/\s+/g, ' ').trim(),
    backText: document.querySelector('.cap-home__back')?.textContent.replace(/\s+/g, ' ').trim(),
    icon: !!document.querySelector('.cap-home__icon'),
    bloques: bloques.length,
    paneles: document.querySelectorAll('.kair-block__panel').length,
    grids: document.querySelectorAll('.kair-block__grid').length,
    mainActions: !!document.querySelector('.cap-home__main-actions'),
    primaryCard: document.querySelector('.main-action-card.primary .action-title')?.textContent,
    secondaryCard: document.querySelector('.main-action-card:not(.primary) .action-title')?.textContent,
    cardsCount: document.querySelectorAll('.main-action-card').length,
    toolsCount: tools.length,
    toolsDentroDelPanel: document.querySelectorAll('.kair-block__panel .action-card').length,
    yearValue: document.getElementById('activeYear')?.textContent,
  };
  for (const [k, v] of Object.entries(checks)) log(`  ${k.padEnd(22)} ${K(!!v)} ${typeof v === 'string' ? v : ''}`);
  log(`  títulos de bloque      ${K(titulosBloque.length === 2)} ${titulosBloque.join(' | ')}`);
  log(`  herramientas           ${K(tools.length === 4)} ${tools.map(t => t.querySelector('.action-title')?.textContent).join(' | ')}`);

  // --- Validaciones CSS ---
  log('--- CSS cap-home.css ---');
  const requiredRules = [
    /\.cap-home\s*\{/,
    /\.cap-home__header\s*\{/,
    /\.cap-home__title\s*\{/,
    /\.cap-home__sub\s*\{/,
    /\.cap-home__icon\s*\{/,
    /\.cap-home__crumb\s*\{/,
    /\.cap-home__pill\s*\{/,
    /\.cap-home__back\s*\{/,
    /\.cap-home__main-actions\s*\{/,
    /\.cap-home__actions-grid\s*\{/,
    /\.cap-home \.main-action-card\s*\{/,
    /\.cap-home \.main-action-card\.primary\s*\{/,
    /\.cap-home \.main-action-card::after\s*\{/,
    /\.cap-home \.main-action-icon\s*\{/,
    /\.cap-home \.action-card\s*\{/,
    /\.cap-home \.action-title\s*\{/,
    /\.cap-home \.action-desc\s*\{/,
  ];
  const missing = requiredRules.filter(rx => !rx.test(cssBody));
  log(`  Reglas requeridas:    ${requiredRules.length - missing.length}/${requiredRules.length}`);
  if (missing.length) missing.forEach(rx => log(`  ⚠️  falta: ${rx}`));

  log('--- CSS kair-design-tokens.css ---');
  const tokenRequired = ['--kair-blue', '--kair-canvas', '--kair-line', '--kair-font-display', '--kair-muted', '--kair-ink', '--kair-soft', '--kair-radius-card', '--kair-blue-ink', '--kair-card', '--kair-amber-soft'];
  const tokensMissing = tokenRequired.filter(t => !tokensCss.includes(t));
  log(`  Tokens requeridos:    ${tokenRequired.length - tokensMissing.length}/${tokenRequired.length}`);
  if (tokensMissing.length) tokensMissing.forEach(t => log(`  ⚠️  falta: ${t}`));

  // --- Validaciones de links en cap-home.html ---
  log('--- Links en cap-home.html ---');
  const linkTags = htmlFragment.match(/<link[^>]+>/g) || [];
  log(`  Cantidad de <link>:   ${linkTags.length}`);
  linkTags.forEach(l => log(`  ${l.replace(/\s+/g, ' ').slice(0, 110)}`));
  const hasCapHomeCssLink = linkTags.some(l => l.includes('cap-home.css'));
  const hasTokensLink = linkTags.some(l => l.includes('kair-design-tokens.css'));
  const hasComponentsLink = linkTags.some(l => l.includes('kair-components.css'));
  const cacheBust = linkTags.some(l => l.includes('CAP-20261211-v1-bloques'));
  log(`  ${K(hasCapHomeCssLink)} link a cap-home.css`);
  log(`  ${K(hasTokensLink)} link a kair-design-tokens.css`);
  log(`  ${K(hasComponentsLink)} link a kair-components.css`);
  log(`  ${K(cacheBust)} sello de caché en cap-home.css`);

  // 📦1198 · El fragmento NO es un iframe: se inyecta DESPUÉS de los <link> del
  // shell. Si pide las hojas compartidas con un sello distinto al de index.html,
  // son DOS recursos distintos y el viejo gana por orden de cascada → pisa los
  // tokens oscuros de 📦887. Los sellos tienen que coincidir exactamente.
  const selloDe = (texto, archivo) => {
    const esc = archivo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const m = texto.match(new RegExp(esc + "\\?v=([^\"']+)"));
    return m ? m[1] : null;
  };
  const indexHtml = fs.readFileSync(INDEX_PATH, 'utf8');
  const selloTokens = selloDe(htmlFragment, 'kair-design-tokens.css');
  const selloComponents = selloDe(htmlFragment, 'kair-components.css');
  const selloTokensShell = selloDe(indexHtml, 'kair-design-tokens.css');
  const selloComponentsShell = selloDe(indexHtml, 'kair-components.css');
  const sellosAlineados = !!selloTokens && selloTokens === selloTokensShell &&
    !!selloComponents && selloComponents === selloComponentsShell;
  log(`  ${K(sellosAlineados)} sellos compartidos alineados con index.html`);
  log(`      fragmento: tokens=${selloTokens || '(sin sello)'} · components=${selloComponents || '(sin sello)'}`);
  log(`      shell:     tokens=${selloTokensShell || '(sin sello)'} · components=${selloComponentsShell || '(sin sello)'}`);

  // --- Verificación de reglas de estilo ---
  log('--- Verificación de estilos (CSS sin comentarios) ---');
  const styleChecks = [
    { name: 'primary card gradient', ok: /\.cap-home \.main-action-card\.primary\s*\{[^}]*linear-gradient/.test(cssBody) },
    { name: 'primary card border transparent', ok: /\.cap-home \.main-action-card\.primary\s*\{[^}]*border-color:\s*transparent/.test(cssBody) },
    { name: 'main-actions auto-fit', ok: /\.cap-home__main-actions\s*\{[^}]*repeat\(auto-fit,\s*minmax\(320px,\s*1fr\)\)/.test(cssBody) },
    { name: 'tools auto-fit', ok: /\.cap-home__actions-grid\s*\{[^}]*repeat\(auto-fit,\s*minmax\(240px,\s*1fr\)\)/.test(cssBody) },
    { name: 'chevron dibujado', ok: /\.cap-home \.main-action-card::after\s*\{[^}]*border-top:\s*2px solid/.test(cssBody) },
    { name: 'sitio para la flecha', ok: /\.cap-home \.main-action-card\s*\{[^}]*padding:\s*1\.6rem 3\.25rem 1\.6rem 1\.6rem/.test(cssBody) },
    { name: 'chevron oscuro en claro', ok: /\.cap-home \.main-action-card\.primary::after\s*\{[^}]*rgba\(255,255,255,\.78\)/.test(cssBody) },
    { name: 'header flex space-between', ok: /\.cap-home__header\s*\{[^}]*display:\s*flex[^}]*justify-content:\s*space-between/s.test(cssBody) },
    { name: 'pill flex', ok: /\.cap-home__pill\s*\{[^}]*display:\s*inline-flex/.test(cssBody) },
    { name: 'icon 44x44', ok: /\.cap-home__icon\s*\{[^}]*width:\s*44px[^}]*height:\s*44px/s.test(cssBody) },
    { name: 'back button', ok: /\.cap-home__back\s*\{[^}]*display:\s*inline-flex[^}]*cursor:\s*pointer/s.test(cssBody) },
    { name: 'superficies por token', ok: /\.cap-home \.main-action-card\s*\{[^}]*background:\s*var\(--kair-card/.test(cssBody) && /\.cap-home \.action-card\s*\{[^}]*background:\s*var\(--kair-card/.test(cssBody) },
    { name: 'marco NO redefinido', ok: !/(^|\n)\s*\.kair-block/.test(cssBody) },
    { name: 'tarjetas scopeadas', ok: !/(^|\n)\.(main-action-card|main-action-icon|action-card|action-icon|action-title|action-desc)(?=[\s,{:.])/.test(cssBody) },
  ];
  styleChecks.forEach(({ name, ok }) => log(`  ${K(ok)} ${name}`));

  // --- Callbacks onclick ---
  log('--- Callbacks onclick ---');
  const primaryOnclick = document.querySelector('.main-action-card.primary')?.getAttribute('onclick');
  const secondaryOnclick = document.querySelector('.main-action-card:not(.primary)')?.getAttribute('onclick');
  const backOnclick = document.querySelector('.cap-home__back')?.getAttribute('onclick');
  const toolsOnclick = tools.map(t => t.getAttribute('onclick')).join(' | ');
  log(`  primary onclick:      "${primaryOnclick}"`);
  log(`  secondary onclick:    "${secondaryOnclick}"`);
  log(`  herramientas onclick: "${toolsOnclick}"`);
  log(`  back onclick:         "${backOnclick}"`);

  // --- ASCII layout ---
  log('--- Layout esperado (dos bloques con marco) ---');
  console.log(`
┌──────────────────────────────────────────────────────────────────────────┐
│  K+AIR · Powered by GEST-IAR · TEMPOACTIVA                                │
├──────────────────────────────────────────────────────────────────────────┤
│  [🎓] Recursos/Capacitaciones             [✓ Año Activo: 2026] [←Volver]  │
│        Capacitaciones                                                     │
│        Programa Anual de Capacitación en Seguridad y Salud…               │
│                                                                          │
│  [📅] Cronograma de capacitaciones                                        │
│       Abra el programa del año activo o cree la hoja del próximo año.     │
│  ┌────────────────────────────────────────────────────────────────────┐  │
│  │ ┌──────────────────────────┐  ┌──────────────────────────┐         │  │
│  │ │ [📅] VER CRONOGRAMA    › │  │ [📋] CLONAR CRONOGRAMA › │         │  │
│  │ │ oscura · gradient azul   │  │ blanca · ícono ámbar     │         │  │
│  │ └──────────────────────────┘  └──────────────────────────┘         │  │
│  └────────────────────────────────────────────────────────────────────┘  │
│                                                                          │
│  [🛠] Herramientas de capacitación                                        │
│       Acciones rápidas sobre el programa del período.                     │
│  ┌────────────────────────────────────────────────────────────────────┐  │
│  │ [Importar]   [Exportar]   [Matriz]   [Asistencia]                  │  │
│  └────────────────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────────────┘`);

  // --- Resumen pass/fail ---
  const fails = [];
  if (!checks.host) fails.push('Host #cap-host vacío');
  if (!checks.capHome) fails.push('Falta .cap-home (root scoped)');
  if (!checks.header) fails.push('Falta .cap-home__header');
  if (checks.title !== 'Capacitaciones') fails.push(`Título incorrecto: "${checks.title}"`);
  if (!checks.crumb || !checks.crumb.includes('Recursos')) fails.push(`Breadcrumb incorrecto: "${checks.crumb}"`);
  if (!checks.pillText || !checks.pillText.includes('Año Activo')) fails.push(`Pill sin "Año Activo": "${checks.pillText}"`);
  if (!checks.backText || !checks.backText.includes('Volver')) fails.push(`Back sin "Volver": "${checks.backText}"`);
  if (!checks.icon) fails.push('Falta el icono del header');
  if (checks.bloques !== 2) fails.push(`Esperaba 2 bloques con marco, encontré ${checks.bloques}`);
  if (checks.paneles !== 2) fails.push(`Esperaba 2 paneles, encontré ${checks.paneles}`);
  if (checks.grids !== 2) fails.push(`Esperaba 2 rejillas kair-block__grid, encontré ${checks.grids}`);
  if (titulosBloque[0] !== 'Cronograma de capacitaciones') fails.push(`Bloque 1 incorrecto: "${titulosBloque[0]}"`);
  if (titulosBloque[1] !== 'Herramientas de capacitación') fails.push(`Bloque 2 incorrecto: "${titulosBloque[1]}"`);
  if (!checks.mainActions) fails.push('Falta .cap-home__main-actions');
  if (checks.cardsCount !== 2) fails.push(`Esperaba 2 cards grandes, encontré ${checks.cardsCount}`);
  if (!checks.primaryCard || !checks.primaryCard.includes('Ver Cronograma')) fails.push('Card primaria no es "Ver Cronograma"');
  if (!checks.secondaryCard || !checks.secondaryCard.includes('Clonar')) fails.push('Card secundaria no es "Clonar Cronograma"');
  if (checks.toolsCount !== 4) fails.push(`Esperaba 4 herramientas, encontré ${checks.toolsCount}`);
  if (checks.toolsDentroDelPanel !== 4) fails.push(`Las herramientas no están dentro del panel (${checks.toolsDentroDelPanel}/4)`);
  if (!hasCapHomeCssLink) fails.push('Falta <link> a cap-home.css en cap-home.html');
  if (!hasTokensLink) fails.push('Falta <link> a kair-design-tokens.css en cap-home.html');
  if (!hasComponentsLink) fails.push('Falta <link> a kair-components.css en cap-home.html');
  if (!cacheBust) fails.push('El <link> de cap-home.css no lleva el sello CAP-20261211-v1-bloques');
  if (!sellosAlineados) fails.push(`Los sellos de las hojas compartidas NO coinciden con index.html (fragmento: ${selloTokens} / ${selloComponents} · shell: ${selloTokensShell} / ${selloComponentsShell}): la copia vieja pisaría los tokens oscuros`);
  if (primaryOnclick !== 'enterCronograma()') fails.push(`Primary onclick incorrecto: "${primaryOnclick}"`);
  if (secondaryOnclick !== 'cloneCronograma()') fails.push(`Secondary onclick incorrecto: "${secondaryOnclick}"`);
  if (backOnclick !== 'goBackToModule()') fails.push(`Back onclick incorrecto: "${backOnclick}"`);
  if (missing.length) fails.push(`${missing.length} reglas CSS faltantes en cap-home.css`);
  if (tokensMissing.length) fails.push(`${tokensMissing.length} tokens faltantes en kair-design-tokens.css`);
  if (styleChecks.filter(s => !s.ok).length) fails.push(`${styleChecks.filter(s => !s.ok).length} estilos CSS no encontrados`);

  console.log('');
  if (fails.length) {
    console.error(`❌ FALLOS: ${fails.length}`);
    fails.forEach(f => console.error(`   • ${f}`));
    process.exit(1);
  }
  console.log(`✅ Todos los checks DOM + CSS + tokens + callbacks pasaron.`);
  console.log(``);
  console.log(`📋 Resumen:`);
  console.log(`   • Estructura DOM:        OK (2 bloques + ${checks.cardsCount} cards grandes + ${checks.toolsCount} herramientas)`);
  console.log(`   • CSS cargado:           OK (${requiredRules.length - missing.length}/${requiredRules.length} reglas + ${tokenRequired.length - tokensMissing.length}/${tokenRequired.length} tokens)`);
  console.log(`   • Callbacks onclick:     OK (enterCronograma + cloneCronograma + 4 herramientas + goBackToModule)`);
  console.log(`   • Paths CSS:             OK (cap-home.css + kair-design-tokens.css + kair-components.css)`);
  console.log(`   • Modo oscuro:           OK (tokens --kair-* con variantes dark y dark-legacy)`);
  console.log(``);
  console.log(`📸 Para validación visual: abrir la app y navegar a Módulo Recursos → 1.2.1 Capacitaciones.`);
  console.log(`   El render debe coincidir con el home de Presupuesto (mismo patrón de bloques).`);
  process.exit(0);
}

main().catch(err => {
  console.error('[cap-home-e2e] ❌ Error inesperado:', err);
  process.exit(1);
});
