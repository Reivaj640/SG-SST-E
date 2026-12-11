/* plan-datos.js · El MOTOR DE DATOS del Plan de Trabajo Anual.
   Lo comparten las DOS pantallas del modulo:
     · plan-view.html   (Dashboard de Avance + Cronograma)
     · plan-informe.html (Informe Gerencial, su propia pantalla)
   Vive fuera de las dos porque el informe promete LOS MISMOS numeros que el
   tablero: si el KPI se calculara dos veces, un dia los dos contarian
   distinto. Este archivo es el UNICO lugar donde se calcula.
   📦1190 · Se saco del <script> de plan-view.html sin cambiar ni una linea
   del calculo: es el mismo codigo, en el ambito de window (las dos pantallas
   lo cargan con <script src>).
   NOTA · cargarAnio() llama a rebuildFromData(), que cada pantalla define:
   la vista redibuja el tablero y el gantt; el informe redibuja el documento. */
var LOG = '[K+AIRPLAN]';
function log(mod, acc, st, detail){
  var line = LOG + '[' + mod + '][' + acc + '][' + st + ']';
  if (detail) line += ' ' + detail;
  console.log(line);
}

var MESES = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];

var POR_MES = [];
var ESTADOS_BARRAS = [
  {n:'Sin programar', v:0, t:'slate', def:'Ningún mes marcado en el año'},
  {n:'Pendientes',    v:0, t:'amber', def:'Solo tienen meses por cumplir'},
  {n:'Cumplidas',     v:0, t:'green', def:'Tienen al menos un mes cumplido'}
];
var CATEGORIAS = [];
var KPI = { programadas:0, realizadas:0, pendientes:0, vencidas:0, pct:0, actividades:0, conAvance:0, soloPendientes:0, sinProgramar:0 };
var ARBOL = [];
var ANIOS = [];
var anioSel = new Date().getFullYear();

var REAL = {
  company: '',
  submodulePath: null,
  periodsData: {},
  availableFilesMap: {},
  isSaving: false,
  saveTimer: null,
  demo: false
};

function esc(s){
  return String(s == null ? '' : s)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

/* ------- Comunicaci\u00f3n con el proceso principal (mismo contrato que plan-viewer.js) ------- */
function callParentAPI(type, payload){
  return new Promise(function(resolve, reject){
    var requestId = 'req-' + Date.now() + '-' + Math.random();
    function handleResponse(event){
      if (event.origin !== 'file://' || event.source !== window.parent) return;
      var response = event.data;
      if (response && response.type === type + '-response' && response.requestId === requestId){
        window.removeEventListener('message', handleResponse);
        if (response.payload && response.payload.success) resolve(response.payload);
        else reject(new Error((response.payload && response.payload.error) || 'Error desde el proceso principal'));
      }
    }
    window.addEventListener('message', handleResponse);
    window.parent.postMessage({ type: type + '-request', payload: payload, requestId: requestId }, 'file://');
  });
}

async function detectarPeriodos(){
  var sub = await callParentAPI('find-submodule-path', {
    company: REAL.company,
    module: 'Gesti\u00f3n Integral',
    submodule: '2.4.1 Plan de Trabajo Anual'
  });
  if (!sub.success) throw new Error('No se encontr\u00f3 la carpeta del subm\u00f3dulo');
  REAL.submodulePath = sub.path;
  var result = await callParentAPI('get-documents-in-folder', sub.path);
  REAL.availableFilesMap = {};
  if (result.success && result.files && Array.isArray(result.files)){
    var exts = ['.xls', '.xlsx', '.xlsm'];
    result.files.forEach(function(item){
      var ext = item.name.substring(item.name.lastIndexOf('.')).toLowerCase();
      if (exts.indexOf(ext) !== -1 && item.name.indexOf('~$') !== 0){
        var m = item.name.match(/20\d{2}/);
        /* 📦1166 · Si están los dos (el .xls del cliente y la copia .xlsx en la
           que la app trabaja), se apunta a la COPIA: es la que tiene los cambios
           guardados. Si se apuntara al .xls, el usuario vería el plan viejo. */
        var anio = m[0];
        var actual = REAL.availableFilesMap[anio];
        var esCopia = /\.xlsx$/i.test(item.name);
        var actualEsCopia = actual && /\.xlsx$/i.test(actual);
        if (!actual || (esCopia && !actualEsCopia)) REAL.availableFilesMap[anio] = item.name;
      }
    });
  }
  ANIOS = Object.keys(REAL.availableFilesMap).sort(function(a, b){ return b - a; })
    .map(function(y){ return parseInt(y, 10); });
}

async function processExcelBuffer(buffer, year){
  try {
    if (buffer && buffer.length > 0){
      var result = await callParentAPI('process-excel-data', { buffer: buffer, company: REAL.company, period: year });
      if (result.success){
        var out = {};
        out[year] = (result.data && result.data[year]) || [];
        return out;
      }
    }
  } catch(e){ console.warn('[PLAN] process-excel-data:', e.message); }
  return {};
}

async function cargarAnio(year){
  var fileName = REAL.availableFilesMap[year];
  if (fileName){
    var fp = await callParentAPI('get-file-path', { directory: REAL.submodulePath, fileName: fileName });
    if (!fp.success) throw new Error('No se encontr\u00f3 el archivo del plan ' + year);
    /* 📦1161 · La reparación solo aplica a los .xlsx (deshace los merges B:C que
       dejó un guardado anterior). Con un .xls el proceso principal no lo puede leer y
       devolvía 'No se encontró hoja en el archivo': un aviso que asustaba sin
       motivo, porque el archivo se acababa de leer bien. */
    if (/\.xlsx$/i.test(fileName)){
      try {
        var repair = await callParentAPI('repair-plan-trabajo-excel', { filePath: fp.path });
        if (repair.success && (repair.unmergedCount > 0 || repair.restoredCount > 0)){
          console.log('[PLAN] Auto-repair: ' + repair.unmergedCount + ' merges, ' + repair.restoredCount + ' valores restaurados');
        }
      } catch(e){ console.warn('[PLAN] Auto-repair omitido:', e.message); }
    }
    var result = await callParentAPI('read-excel-file', { filePath: fp.path });
    if (!result.success) throw new Error('No se pudo leer el archivo del plan ' + year);
    var processed = await processExcelBuffer(result.data, year);
    REAL.periodsData[year] = processed[year] || [];
  } else {
    REAL.periodsData[year] = [
      { id: Date.now(), name: 'PLAN ANUAL ' + year, level: 1, type: 'header', expanded: true, months: [], responsible: 'Profesional SST' }
    ];
  }
  rebuildFromData(year);
}

/* ------- Modelo de datos: jerarqu\u00eda real (niveles 1-4) -> \u00e1rbol de carpetas ------- */

function buildArbol(items){
  var arbol = [], folder = null, grupo = null;
  (items || []).forEach(function(it){
    if (it.type === 'activity' || it.level === 4){
      var act = { id: it.id, nombre: esc(it.name), resp: it.responsible || '', obs: it.observations || '', est: {}, _ref: it };
      /* 📦1182 · La marca del Excel puede venir en minúscula o con espacios
         ('p', 'c', ' C '): el módulo las descartaba y contaba 5 celdas menos,
         y además 5 actividades figuraban como "sin programar" teniendo marca.
         Se normaliza UNA vez, acá, y todo lo demás trabaja con 'C' / 'P'. */
      (it.months || []).forEach(function(v, i){
        var marca = String(v == null ? '' : v).trim().toUpperCase();
        if (marca === 'C' || marca === 'P') act.est[i + 1] = marca;
      });
      if (grupo) grupo.hijos.push(act);
      else if (folder) (folder.hijos = folder.hijos || []).push(act);
      return;
    }
    if (it.level === 1){
      folder = { tipo: 'folder', nombre: esc(it.name), abierto: it.expanded !== false, _ref: it, grupos: [] };
      grupo = null;
      arbol.push(folder);
      return;
    }
    if (folder){
      grupo = { nombre: esc(it.name), _ref: it, hijos: [] };
      folder.grupos.push(grupo);
    }
  });
  arbol.forEach(function(f){ if (f.grupos && f.grupos.length === 0) delete f.grupos; });
  return arbol;
}

/* ------- Indicadores y gr\u00e1ficas derivadas de los datos reales ------- */

/* 📦1199 · LA REGLA DE LOS MESES YA CERRADOS. Una sola, y vive en el
   motor COMPARTIDO: la usan el tablero y el informe. Si cada pantalla
   tuviera la suya, un día dirían cosas distintas.
     · Año EN CURSO: están cerrados los meses que YA PASARON. El mes en
       curso NO está cerrado: todavía hay tiempo dentro del mes para
       cumplir (trampa 374: un 0 inventado aquí sería una mentira).
     · Año PASADO: los DOCE meses están cerrados (el año ya terminó).
     · Año FUTURO: ninguno (todavía no empieza).
   Antes la regla solo miraba "el plan es del año en curso": para un
   plan de un año ya cerrado devolvía 0 meses cerrados, y el informe de
   diciembre generado en enero decía que no había nada vencido, cuando
   TODAS las pendientes de ese año lo están. */
function mesesCerradosDe(anio){
  var y = parseInt(anio, 10);
  if (!y || isNaN(y)) return 0;
  var actual = new Date().getFullYear();
  if (y > actual) return 0;
  if (y < actual) return 12;
  return new Date().getMonth();
}

function computeDerived(){
  var year = String(anioSel);
  /* 📦1199 · La regla es UNA (mesesCerradosDe): el tablero y el informe
     usan la misma, así que no pueden discrepar. */
  var cerrados = mesesCerradosDe(year);
  var completed = 0, pending = 0, overdue = 0, marked = 0;
  /* 📦1199 · El CORTE: lo que ya debía estar hecho a esta fecha (los
     meses cerrados). Es el número que NO castiga al plan que va bien:
     en diciembre, lo de diciembre todavía no tenía que estar hecho. */
  var corteE = 0, corteP = 0;
  /* 📦1182 · Los tres estados de una ACTIVIDAD (no de una celda). */
  var actsTotal = 0, actsConAvance = 0, actsSoloPendientes = 0, actsSinProgramar = 0;
  POR_MES = MESES.map(function(){ return { e: 0, p: 0 }; });
  CATEGORIAS = [];
  ARBOL.forEach(function(f){
    var ce = 0, cp = 0, sp = 0;
    function countAct(a){
      var tieneC = false, tieneP = false;
      Object.keys(a.est).forEach(function(k){
        var v = a.est[k], idx = parseInt(k, 10) - 1;
        if (idx < 0 || idx > 11) return;
        if (v === 'C'){
          completed++; marked++; POR_MES[idx].e++; ce++; tieneC = true;
          if (idx < cerrados) corteE++;
        }
        else if (v === 'P'){
          pending++; marked++; POR_MES[idx].p++; cp++; tieneP = true;
          if (idx < cerrados){ overdue++; corteP++; }
        }
      });
      actsTotal++;
      if (tieneC) actsConAvance++;
      else if (tieneP) actsSoloPendientes++;
      else { actsSinProgramar++; sp++; }
    }
    (f.hijos || []).forEach(countAct);
    (f.grupos || []).forEach(function(g){ g.hijos.forEach(countAct); });
    /* 📦1185 · sp = actividades SIN PROGRAMAR de esta línea (no celdas). */
    CATEGORIAS.push({ n: f.nombre, e: ce, p: cp, sp: sp });
  });
  KPI = {
    programadas: marked,
    realizadas: completed,
    pendientes: pending,
    vencidas: overdue,
    pct: marked > 0 ? Math.round(completed / marked * 100) : 0,
    /* 📦1199 · EL CORTE: de lo que ya debía estar hecho a esta fecha,
       ¿cuánto se cumplió? El "% de ejecución" del año completo
       incluye los meses que todavía no han terminado (en diciembre,
       lo de diciembre todavía no debía estar hecho). "aplica: false" =
       no hay nada que debiera estar hecho todavía (un plan que empieza,
       o un año que no empieza): se DICE, no se inventa un 0. */
    aLaFecha: {
      mesesCerrados: cerrados,
      celdas: corteE + corteP,
      ejecutadas: corteE,
      pendientes: corteP,
      pct: (corteE + corteP) > 0 ? Math.round(corteE / (corteE + corteP) * 100) : null,
      aplica: (corteE + corteP) > 0
    },
    /* 📦1182 · El KPI es por CELDAS (cada mes de cada actividad cuenta 1).
       Los tres de abajo son por ACTIVIDAD y suman el total del plan: son
       los que pintan "Actividades por Estado". */
    actividades: actsTotal,
    conAvance: actsConAvance,
    soloPendientes: actsSoloPendientes,
    sinProgramar: actsSinProgramar
  };
  ESTADOS_BARRAS = [
    { n: 'Sin programar', v: actsSinProgramar, t: 'slate', def: 'Ningún mes marcado en el año' },
    { n: 'Pendientes', v: actsSoloPendientes, t: 'amber', def: 'Solo tienen meses por cumplir' },
    { n: 'Cumplidas', v: actsConAvance, t: 'green', def: 'Tienen al menos un mes cumplido' }
  ];
}


/* ═══════════════ DATOS DE DEMOSTRACION (fallback sin datos reales) ═══════════════
   Los comparten las DOS pantallas: si cada una trajera su propia demo, el
   informe podria mostrar un plan y el tablero otro. */
/* ------- Datos demo (fallback aut\u00f3nomo / previsualizaci\u00f3n) ------- */
var DEMO_POR_MES = [ /* e: ejecutadas \u00b7 p: planificadas (pendientes) */
  {e:15,p:1},{e:22,p:1},{e:24,p:0},{e:19,p:0},{e:18,p:2},{e:9,p:13},
  {e:10,p:9},{e:2,p:19},{e:0,p:21},{e:0,p:21},{e:0,p:24},{e:0,p:24}
];
/* 📦1182 · La demo también cuenta ACTIVIDADES (las 16 del árbol de muestra):
   12 con al menos un mes cumplido, 4 solo con meses por cumplir, 0 sin marcar. */
var DEMO_ESTADOS_BARRAS = [
  {n:'Sin programar', v:0,  t:'slate', def:'Ningún mes marcado en el año'},
  {n:'Pendientes',    v:4,  t:'amber', def:'Solo tienen meses por cumplir'},
  {n:'Cumplidas',     v:12, t:'green', def:'Tienen al menos un mes cumplido'}
];
var DEMO_CATEGORIAS = [
  {n:'Medicina Preventiva y del Trabajo', e:95, p:110},
  {n:'Seguridad Industrial',              e:20, p:15},
  {n:'Higiene Industrial',                e:1,  p:3},
  {n:'Verificaci\u00f3n y Mejoramiento',      e:3,  p:7}
];
/* 📦1199 · La demo es una foto fija: sus "vencidas" (87) son las P de los
   meses ya cerrados de ESE plan (Ene-Oct: el prefijo de las P del dataset,
   lo fija el test 1194). Su CORTE es el de la foto: 119 C + 87 P = 206
   celdas = 58%. La nota de corte lee el CORTE, no el reloj, para que la
   tarjeta y la nota nunca se contradigan. */
var DEMO_KPI = { programadas:254, realizadas:119, pendientes:135, vencidas:87, pct:47, actividades:16, conAvance:12, soloPendientes:4, sinProgramar:0,
  aLaFecha: { mesesCerrados:10, celdas:206, ejecutadas:119, pendientes:87, pct:58, aplica:true } };
var DEMO_ARBOL = [
  { tipo:'folder', nombre:'Medicina Preventiva y del Trabajo', abierto:true, hijos:[
    { id:1,  nombre:'Revisi\u00f3n y actualizaci\u00f3n de procedimientos', resp:'Profesional SST', obs:'', est:{2:'C',4:'C'} },
    { id:2,  nombre:'Actualizaci\u00f3n de formatos de gesti\u00f3n',       resp:'Profesional SST', obs:'', est:{3:'C'} },
    { id:4,  nombre:'Actualizaci\u00f3n de profesigrama',              resp:'Profesional SST', obs:'', est:{3:'C'} },
    { id:5,  nombre:'Actualizaci\u00f3n de matriz de ausentismo',      resp:'Profesional SST', obs:'', est:{1:'C',2:'C',3:'C',4:'C',5:'C',6:'C',7:'C',8:'C',9:'P',10:'P',11:'P',12:'P'} },
    { id:6,  nombre:'Actualizaci\u00f3n de pol\u00edtica de seguridad',     resp:'Profesional SST', obs:'', est:{1:'C'} },
    { id:7,  nombre:'Actualizaci\u00f3n de programa de seguridad',     resp:'Profesional SST', obs:'', est:{5:'C'} },
    { id:8,  nombre:'Aplicaci\u00f3n y tabulaci\u00f3n de pruebas',         resp:'Profesional SST', obs:'', est:{11:'P'} },
    { id:9,  nombre:'Ejecuci\u00f3n de planes de acci\u00f3n',              resp:'Profesional SST', obs:'', est:{10:'P'} },
    { id:10, nombre:'Divulgaci\u00f3n de la pol\u00edtica de seguridad',    resp:'Profesional SST', obs:'', est:{1:'C',2:'C',3:'C',4:'C',5:'C',6:'C',7:'C',8:'C',9:'P',10:'P',11:'P',12:'P'} }
  ]},
  { tipo:'folder', nombre:'SVE - Desorden M\u00fasculo Esquel\u00e9tico', abierto:true, grupos:[
    { nombre:'PLANEAR', hijos:[
      { id:11, nombre:'Revisi\u00f3n de resultados de ex\u00e1menes m\u00e9dicos', resp:'Profesional SST', obs:'', est:{1:'C',2:'C',3:'C',4:'C',5:'C',6:'C',7:'C',8:'C',9:'P',10:'P',11:'P',12:'P'} },
      { id:12, nombre:'An\u00e1lisis de estad\u00edsticas de morbilidad',     resp:'Profesional SST', obs:'', est:{1:'C',2:'C',3:'C',4:'C',5:'C',6:'C',7:'C',8:'C',9:'P',10:'P',11:'P',12:'P'} },
      { id:13, nombre:'Revisi\u00f3n de matriz de peligros y riesgos',   resp:'Profesional SST', obs:'', est:{6:'P'} },
      { id:14, nombre:'Revisi\u00f3n de diagn\u00f3stico de salud',           resp:'Profesional SST', obs:'', est:{3:'C'} },
      { id:15, nombre:'Actualizaci\u00f3n de base de personal',          resp:'Profesional SST', obs:'', est:{1:'C',2:'C',3:'C',4:'C',5:'C',6:'C',7:'C',8:'C',9:'P',10:'P',11:'P',12:'P'} },
      { id:16, nombre:'Reuniones con grupo asesor para el SVE',          resp:'Profesional SST', obs:'', est:{3:'C',5:'C',7:'C',9:'P',11:'P'} }
    ]},
    { nombre:'HACER', hijos:[
      { id:17, nombre:'Realizar el diagn\u00f3stico del Sistema de gesti\u00f3n', resp:'Profesional SST', obs:'', est:{9:'P'} }
    ]}
  ]}
];
var DEMO_ANIOS = [2026, 2025];
/* ------- Datos demo (fallback) ------- */
function applyDemoFallback(){
  REAL.demo = true;
  POR_MES = DEMO_POR_MES.map(function(d){ return { e: d.e, p: d.p }; });
  ESTADOS_BARRAS = DEMO_ESTADOS_BARRAS.map(function(d){ return { n: d.n, v: d.v, t: d.t, def: d.def }; });
  CATEGORIAS = DEMO_CATEGORIAS.map(function(d){ return { n: d.n, e: d.e, p: d.p, sp: d.sp || 0 }; });
  KPI = { programadas: DEMO_KPI.programadas, realizadas: DEMO_KPI.realizadas, pendientes: DEMO_KPI.pendientes, vencidas: DEMO_KPI.vencidas, pct: DEMO_KPI.pct, actividades: DEMO_KPI.actividades, conAvance: DEMO_KPI.conAvance, soloPendientes: DEMO_KPI.soloPendientes, sinProgramar: DEMO_KPI.sinProgramar,
    aLaFecha: DEMO_KPI.aLaFecha };
  ARBOL = DEMO_ARBOL;
  ANIOS = DEMO_ANIOS.slice();
  anioSel = ANIOS[0];
  REAL.periodsData[String(anioSel)] = [];
}
