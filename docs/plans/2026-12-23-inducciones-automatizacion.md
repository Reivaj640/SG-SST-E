# Plan — Automatización de la sincronización de Inducciones (📦1259)

**Fecha:** 2026-12-23
**Estado:** PLAN escrito y **revisado** (la revisión está en el §10; espera el OK del owner para implementarlo)
**Ronda:** 📦1259 · módulo 1.1 Inducción y Reinducción (Recursos)

---

## 1. El hallazgo

El botón **"Sincronizar"** de la topbar del 1.1 Inducción y Reinducción hace, hoy,
una sola cosa: **actualizar el Excel de inducciones desde Google Forms** (Power
Query) y releer el archivo. No hay horario, no hay resultado guardado, no hay
avance real y solo corre si alguien aprieta el botón.

| Pieza | Qué hace |
|---|---|
| `modules/recursos/inducciones/inducciones-view.html:39` | El botón (ghost, ícono de refresh) en la topbar, junto a "Volver" y "Exportar" |
| `modules/recursos/inducciones/inducciones-logic.js:1431` | `on('#btn-sync', 'click', ...)` → `self.syncFromForms()` |
| `inducciones-logic.js:1583-1618` | `syncFromForms()`: deshabilita el botón y le pone `is-spinning`, abre el notifier "Sincronizando", llama al main, reemplaza `_db`, guarda `_currentHash` y `_lastSyncTime`, repinta y avisa "Sincronización Completa" |
| `main.js:15988-16145` | `ipcMain.handle('sync-inducciones-from-forms')`: busca `<empresa>/1. Recursos/1.1 Inducción y Reinducción` (3 fallbacks de nombre) y el Excel (por nombre: inducción / inducciones / fo-046 / fo_046 / Registro) |
| `main.js:15694-15835` | `refreshExcelPowerQuery(filePath)`: escribe un `.vbs` temporal en `os.tmpdir()` y corre `cscript.exe //Nologo`. El VBS abre **Excel por COM** (`Visible = False`), hace `RefreshAll` (Power Query → Google Forms), espera hasta **60 s** (`BackgroundQueryDownloading`), duerme 2 s, `Save`, `Close`, `Quit` |
| `main.js:15134` | **El segundo llamador**: el auto-fill de Convivencia (el `.xlsb` del SVE Psicosocial) usa la **misma** función de refresh. Si la función se mueve, hay que dejarle el camino (ver §8, paso 1) |
| `main.js:16073-16122` | Relee el Excel con `xlsx` y parsea las filas: fecha col 3, puntaje col 1, estado col 2 (aprobado/reprobado o puntaje ≥ 20), año col 4, nombre col 6 (corta en "total inducciones"), cédula col 7, cargo col 8, género col 11 |
| `main.js:16129-16131` | Invalida la cache `recursos_<EMPRESA>` |
| `main.js:15840-15983` | `check-inducciones-changes`: **no refresca nada** — hace `stat` del Excel, compara el hash `size-mtimeMs` y, si cambió, cuenta los registros. La vista lo llama 1 s después de cargar los datos (`inducciones-logic.js:141`) y pinta el banner "Hay N registros disponibles en Google Forms. ¿Desea sincronizar ahora?" (`:1575`) |
| `main.js:16742` | **El quinto lector**: `calculateInduccionesStats` lee el mismo Excel y alimenta las cards del Dashboard y del Panel de Control (`main.js:3704`, `:8656`, `:17831`), **por fuera del módulo** (ver §5) |
| `preload.js:1049-1051` | Los tres canales: `getInduccionesData`, `syncInduccionesFromForms`, `checkInduccionesChanges` |

### Un hallazgo del banner: hoy nunca aparece

`get-inducciones-data` (`main.js:15686`) devuelve `{ success, data, filePath }` —
**sin `currentHash`**. La vista guarda `this._currentHash = result.currentHash ||
null` (`inducciones-logic.js:134`), así que **al cargar** siempre queda `null`; y
`check-inducciones-changes`, con el hash vacío, devuelve `hasChanges: false`
(`main.js:15922-15930`). Después de una sincronización manual el hash sí llega
(`main.js:16137` → `inducciones-logic.js:1599`), pero `checkForChanges()` **no se
vuelve a llamar** (su único llamador es `inducciones-logic.js:141`).
O sea: **el banner "Hay N registros disponibles en Google Forms" no se muestra
nunca**. Con la automática hay que decidirlo: la recomendación es **arreglarlo**
(que compare contra el hash de la última sincronización y avise de verdad), y si
no se quiere ese aviso, quitar el banner en vez de dejar código muerto.

### El alcance real (lo que NO es)

- **No escribe en la base de la app.** El 1.1 es de solo lectura sobre el Excel:
  las inducciones que se registran a mano viven en memoria y salen por "Exportar".
- **No es una consulta a una API.** La fuente es el **Excel con Power Query**; el
  `RefreshAll` es lo que baja los datos de Google Forms.
- **No hay reloj.** El `check-inducciones-changes` solo mira la fecha del archivo.
- **No guarda el resultado.** Si la app se cierra, no queda registro de que se
  sincronizó ni de que falló.
- **Necesita Excel instalado** en el equipo donde corre la app (COM), e internet
  para que Power Query baje de Forms.

---

## 2. Las decisiones del owner

| # | Decisión | Respuesta |
|---|---|---|
| 1 | ¿Cómo queda el botón "Sincronizar"? | **Un clic sigue sincronizando** y el botón gana el engranaje con la configuración al lado |
| 2 | ¿La automática corre para qué empresa(s)? | **Solo la empresa con la que se está trabajando** (el módulo la registra al abrirse, como el 3.2.1) |
| 3 | ¿El interruptor del panel? | **"Mostrar Excel durante la sincronización"** (el equivalente real del "Mostrar las ventanas del portal") |
| 4 | Si la app está cerrada a la hora | **Como el 3.2.3: la corrida se recupera al abrir la app** |

---

## 3. La referencia: el reloj y lo que se inyecta

No hay que escribir un reloj nuevo. `main/arl-programador.js` (620 líneas) **es el
reloj** y lo que cambia por módulo **se inyecta** (trampa 510). El 3.2.1 ya lo
hizo así con `main/furat-programador.js` (292 líneas): mismo reloj, otro archivo,
otros canales y otra acción.

**El contrato de `crearProgramador(opciones)`** (`arl-programador.js:197`):

| Opción | Para qué |
|---|---|
| `archivo` | Dónde vive la configuración (chico y propio, al lado del `config.json`) |
| `activaPorDefecto` | Si la automatización arranca encendida |
| `etiquetaCorrida` / `etiquetaCarpeta` | Cómo se llama la corrida en el log |
| `etiquetaModulo` | **NUEVA** (ver §4.3): con qué módulo se nombra al reloj en sus mensajes. Default: "la ARL" (lo de hoy) |
| `sinCarpeta` | Que no prepare carpeta (cuando no baja archivos) |
| `leerEmpresas` | Con qué empresas corre (la 3.2.3: las de la config; el 3.2.1: la registrada) |
| `exportar` | **La acción**: recibe `{ empresa, silencioso, mostrarVentana, origen, nit }` y devuelve `{ success, data: { nombre, cantidad, empresa } }` |
| `preparar` / `resolverCarpetaArl` | Solo cuando baja archivos |
| `guardarResultadoEmpresa` | Dónde se guarda el resultado de la corrida (por empresa) |
| `sinEmpresasEsError` / `errorSinEmpresas` | Qué pasa cuando no hay empresa con la que trabajar |
| `notificar` / `log` / `cerrarPortal` | Avisos, log y cierre |

**Lo que devuelve el reloj:** `estado()`, `guardarDesde()`, `correr()`,
`iniciar()`, más los helpers `normalizarConfig`, `debeCorrer` y `proximaCorrida`
(exportados para poder probarlos). Reglas: la corrida atrasada se recupera al
abrir la app, el archivo de configuración se escribe con `.tmp` + `rename`, y
`hora` rota o `dias` inválidos caen al valor por defecto.

**La UI de referencia** es el botón `kAutoBtn` del 3.2.3
(`modules/gestion-salud/registro-estadistico/registro-estadistico.html:50-151`):
el cuerpo del botón muestra "Próxima: —" y, mientras corre, el avance con 4
fases; el engranaje abre un **panel flotante** con el interruptor, los 7 días, el
chip de hora con el menú de 96 casillas, el estado y los botones "Descargar
ahora" / "Guardar". El 3.2.1 ya tiene su versión propia de esa estructura
(`modules/gestion-salud/reportes-accidentes/reportes-accidentes-viewer.js`).

---

## 4. El diseño

### 4.1 Los archivos nuevos

| Archivo | Qué hace |
|---|---|
| `sgsst-electron-app/main/inducciones-sync.js` | **La sincronización, extraída tal cual** de `main.js` (buscar carpeta → buscar Excel → refrescar Power Query → parsear → invalidar cache). Sin cambios de comportamiento: es un movimiento de código, no una reescritura. **`refreshExcelPowerQuery` vive acá** y `main.js` la sigue usando para el auto-fill de Convivencia (`main.js:15134`) |
| `sgsst-electron-app/main/inducciones-programador.js` | El reloj de Inducciones: `crearProgramador()` con lo que cambia inyectado + su archivo + sus canales. El gemelo de `furat-programador.js` |
| `sgsst-electron-app/main/inducciones-ultima-sync.js` | La última sincronización **por empresa**, con su error (gemelo de `arl-ultima-descarga.js` / `furat-ultima-consulta.js`), en `inducciones-ultima-sync.json` |

### 4.2 El contrato de la sincronización

```js
// sgsst-electron-app/main/inducciones-sync.js
sincronizarInducciones({ empresa, mostrarVentana, origen, configPath, progreso })
// → { success: true, data: { registros, hash, fecha }, filePath }
// → { success: false, error: { code, message } }
```

- **El botón y el reloj llaman a ESTA función** (nunca un segundo camino: la
  trampa 517 del 📦1257).
- `mostrarVentana` es el campo que ya manda el reloj (`arl-programador.js:369`):
  la función lo traduce al argumento del VBS (`visible`).
- `progreso` es un callback: la función avisa la fase en la que está.

### 4.3 El reloj de Inducciones

```js
// sgsst-electron-app/main/inducciones-programador.js
registrarProgramadorInducciones(app, {
  configPath: configPath,
  sincronizar: (params) => sincronizarInducciones({ ...params, configPath, progreso }),
  guardarResultadoEmpresa: (empresa, res) => ultimaSync.guardarResultadoEmpresa(empresa, res),
  sinEmpresasEsError: true,
  errorSinEmpresas: { code: 'SIN_EMPRESA', message: 'No hay empresa con la que trabajar: abre el 1.1 Inducción y Reinducción de una empresa.' },
  notificar: (corrida) => /* inducciones:programacion-cambio a todas las ventanas */,
  log: (msg) => sendLog('[InduccionesProgramador] ' + msg, 'INFO')
});
```

**El wrapper recibe `sincronizar` y lo pasa a `exportar` del reloj compartido**,
igual que `furat-programador.js` recibe `consultar` y lo pasa a `exportar`
(`furat-programador.js:146-208`). El reloj nunca ve un nombre nuevo: si se
olvida el mapeo, cae al default `SIN_EXPORTADOR` (`arl-programador.js:212`).

Con lo que se inyecta:

| Opción | Valor de Inducciones | Por qué |
|---|---|---|
| `archivo` | `inducciones-programacion.json` | Propio y chico, al lado del `config.json` (que pesa 2,4 MB) |
| `activaPorDefecto` | `false` | La automatización la enciende el owner, no se prende sola |
| `etiquetaCorrida` | `'sincronización'` | En el log y en el botón |
| `etiquetaModulo` | `'las inducciones'` | Para que el mensaje de "ya hay una corrida en curso" (`arl-programador.js:306`, hoy con "de la ARL" hardcodeado) no diga una cosa falsa. **Es el único cambio al reloj compartido** y no altera lo que ven el 3.2.3 ni el 3.2.1 |
| `sinCarpeta` | `true` | No baja nada: el Excel ya está en su sitio |
| `leerEmpresas` | La empresa registrada por el módulo | Decisión del owner |
| `exportar` | `sincronizarInducciones` | La misma del botón |

**Valor por defecto de la configuración:** los días y la hora del reloj (lunes y
viernes, 09:00) pero **apagada** hasta que el owner la encienda.

### 4.4 La última sincronización (por empresa)

`inducciones-ultima-sync.json` guarda, por empresa: fecha, hash del archivo,
registros leídos, estado (`terminado` / `error`), mensaje y origen (`manual` /
`automatico`). Es lo que permite que al reabrir el módulo se vea **cómo terminó
la última sincronización, con su error**, y que el banner no se dispare después
de la propia sincronización.

**Las reglas de "dos fuentes" (trampa 516), que el plan tiene que respetar:**

- la **vista** guarda el resultado **rico** (`validado: true`: fases, mensajes,
  avisos, tiempos y origen) y el **main** guarda el **básico** (`validado: false`)
  cuando la corrida termina con la vista cerrada;
- el **básico no pisa el rico** de la misma corrida (se comparan los `inicioTs`);
- **una empresa no pisa a otra**;
- si el estado guardado es error, se muestra el error real y no una tabla vieja.

(Está implementado en `main/furat-ultima-consulta.js:222-228` y
`main/arl-ultima-descarga.js:111,220`.)

### 4.5 Los canales (propios, no se tocan los del 3.2.3 ni los del 3.2.1)

| Canal | Para qué |
|---|---|
| `inducciones:programacion-estado` | La configuración + la próxima corrida + la última sincronización |
| `inducciones:programacion-guardar` | Guarda activa, días, hora y "mostrar Excel" |
| `inducciones:programacion-correr` | Corre **ahora** (la empresa registrada o la pedida) |
| `inducciones:programacion-empresa` | Registra la empresa con la que se está trabajando |
| `inducciones:sync-ultimo` | La última sincronización de una empresa |
| `inducciones:progreso` | El avance en vivo, con su fase, porcentaje y mensaje |

**El clic del botón manual pasa por `inducciones:programacion-correr`**, igual que
el "Consultar en la ARL" del 3.2.1 pasó por el reloj en la 📦1257: así el clic
sigue sincronizando (decisión 1) **y** guarda el resultado por empresa con su
origen `manual`. Si el botón llamara a la sincronización por su cuenta, el
resultado manual no se guardaría y el panel mostraría siempre el de la corrida
automática.

### 4.6 La UI

- **El botón de la topbar** (`#btn-sync`) deja de ser un botón plano: muestra el
  estado (reposo / próxima corrida / avance / error) y gana el **engranaje**, que
  abre el panel. **Un clic en el cuerpo sigue sincronizando** (decisión 1).
- **El panel flotante** (gemelo del del 3.2.3, con las clases **`ind-auto__*`**
  scopeadas bajo `.inducciones-container`, que es como el módulo ya nombra sus
  cosas (`ind-dd__*`); **nada de `kair-ind-*`**, que ya es del módulo de
  Indicadores y se carga global en `index.html:503`):
  - "Que la app sincronice sola" (interruptor) con su resumen ("Todos los lunes y
    viernes a las 09:00" / "Apagada: la sincronización sigue siendo manual");
  - "Mostrar Excel durante la sincronización" (interruptor);
  - los **7 días**;
  - el **chip de hora** con el menú de 96 casillas (cuartos de hora);
  - el **estado**: "Todavía no corrió sola" / "Última: 23/12 09:00 · 42 registros";
  - "**Sincronizar ahora**" y "**Guardar**".
- **El panel no pisa el estado de la última corrida** (trampa 518):
  - "Guardar" avisa en **su propio espacio** (`aria-live="polite"`, un aviso
    propio) y **no** escribe sobre el párrafo de la última corrida;
  - "Sincronizar ahora" **guarda lo que se ve** (interruptor, días, hora)
    **antes** de correr;
  - el guardado confirma con lo que devolvió el main, no con un texto optimista.
- **El avance** con 4 fases propias (abajo).
- **El banner** de "Hay N registros disponibles" hoy no aparece nunca (el hash no
  llega a la vista: ver el hallazgo de arriba). La recomendación es **arreglarlo**:
  que compare contra el hash de la última sincronización y avise de verdad ("hay N
  registros nuevos desde la última sincronización"), y que no se dispare después
  de la propia sincronización. Si el owner no quiere ese aviso, se quita el banner
  en vez de dejar el código muerto.

### 4.7 Las fases del avance

| Fase | Qué está pasando | Cuánto |
|---|---|---|
| 1 · **Archivo** | Busca la carpeta de la empresa y el Excel | Segundos |
| 2 · **Power Query** | Excel por COM: `RefreshAll` y la espera de la descarga de Forms | **Hasta 62 s** (60 s de timeout + 2 s) |
| 3 · **Lectura** | Relee el Excel con `xlsx` y parsea las filas | Segundos |
| 4 · **Datos** | Invalida la cache y recarga la vista | Instantáneo |

---

## 5. Los riesgos (medidos, no supuestos)

1. **Excel tiene que estar instalado** en el equipo donde corre la app. Si no
   está, `CreateObject("Excel.Application")` falla y la corrida se cae. Hoy el
   botón manual tiene la misma limitación, así que no es una regresión, pero la
   automática tiene que **mostrar el error real** ("este equipo no tiene Excel"),
   no un "todo bien".
2. **Un timeout del refresh se reporta como ÉXITO (defecto que ya existe).** En el
   VBS, al vencer los 60 s: `WScript.Echo "WARNING: Timeout..."` + `Exit Do`
   (`main.js:15760-15763`) → sigue a `Save`/`Close`/`Quit` → `SUCCESS` → `Quit 0`
   → `main.js:15820` resuelve **success**. O sea: **Power Query sin bajar = "todo
   bien"**, y hoy el botón manual también miente en ese caso. Hay que cambiar el
   VBS para que el timeout salga con **código ≠ 0** y un mensaje explícito.
3. **Power Query necesita credenciales de Google vivas** en ese equipo. Si la
   sesión expiró, el `RefreshAll` falla: el error se guarda y se muestra.
4. **La app tiene que estar abierta** (decisión 4). La corrida perdida se
   recupera al abrir.
5. **Si el Excel está abierto con ese libro**, el `Workbooks.Open` puede fallar o
   abrir en solo lectura: la corrida falla y avisa.
6. **Dos Excel COM a la vez**: el candado `corriendo` del reloj
   (`arl-programador.js:236`) solo cubre las corridas **del reloj**. Con el botón
   manual yendo por `inducciones:programacion-correr` los dos pasan por el
   reloj, pero el candado tiene que ser **propio** de la sincronización
   (`inducciones-sync.js`), porque dos `RefreshAll` sobre el mismo libro se pisan.
7. **Varias máquinas con la misma carpeta** (Google Drive): si otra está
   escribiendo el archivo, el refresh puede fallar. Es el mismo riesgo que ya
   tiene el archivo en la nube.
8. **El `RefreshAll` puede tardar 62 s**: el botón tiene que mostrar el avance
   (y no congelarse) durante ese rato.
9. **El quinto lector**: las cards del Dashboard y del Panel de Control leen el
   Excel por `calculateInduccionesStats` (`main.js:16742`), por fuera del módulo.
   Si la sincronización falla, esas cards siguen mostrando el número viejo como
   si fuera bueno. **Decisión para el owner:** dejarlo anotado como riesgo (fuera
   de esta ronda) o meterlo (el KPI en `null` en vez de un 0 viejo, como la
   trampa 519). **La recomendación: dejarlo fuera de esta ronda** y tratarlo
   aparte, porque es otro módulo y otra card.

---

## 6. Lo que NO se hace en esta ronda

- **No se corre con la app cerrada** (decisión 4). Eso necesita un script y una
  Tarea programada de Windows: es otro plan.
- **No se toca la base de datos**: Inducciones sigue siendo de solo lectura sobre
  el Excel. Registrar inducciones en la base es otro tema.
- **No se cambian las reglas del reloj compartido**: lo único que se le toca al
  reloj es el texto del mensaje de "ya hay una corrida en curso"
  (`etiquetaModulo`, §4.3), con default igual al de hoy: el 3.2.3 y el 3.2.1 no
  ven ni un cambio.
- **No se tocan las cards del Dashboard ni del Panel de Inducciones** (el quinto
  lector, riesgo 9): queda anotado para otra ronda.
- **No se unifica la búsqueda de carpeta/archivo** entre los cinco lectores que
  la repiten (`main.js:15547, 15848, 15996, 16772`): es tentador, pero es otro
  tema.
- **No se toca el banner** más que para que no mienta después de una
  sincronización (o se quita, si el owner no lo quiere).

---

## 7. La verificación

**Test propio nuevo**: `sgsst-electron-app/main/test-inducciones-programacion-1259.js` (§7).

| Grupo | Qué muerde |
|---|---|
| El reloj | `debeCorrer` y `proximaCorrida` con los días y la hora; la corrida atrasada al abrir; la configuración se guarda en su propio archivo y **no** toca el `config.json`; el valor por defecto es APAGADO; sin empresa hay error (no una corrida "exitosa" de 0) |
| El camino único | El botón manual **y** el reloj llaman a la **misma** función: una mordida que duplique el camino tiene que caer |
| La sincronización | El VBS recibe el argumento de visibilidad; **un timeout se devuelve como error, no como éxito**; un error de Excel se devuelve con su mensaje, no se traga |
| La última sincronización | Se guarda por empresa **con su error** (rico/básico, `validado`, `inicioTs`) y se restaura al reabrir |
| El avance | Las 4 fases llegan en orden con su porcentaje |
| La UI | El engranaje abre el panel flotante; los 7 días; el chip de hora; "Guardar" avisa en su propio espacio y **no pisa** el estado de la última corrida; "Sincronizar ahora" guarda antes de correr; el botón sigue sincronizando con un clic |
| Mordidas | Cada defecto tiene que poner el test en rojo (mutando el archivo real en memoria) |

**Batería**: la familia de Inducciones + el 3.2.1 + el 3.2.3 + el reloj, con el
**código de salida** decidiendo (no el resumen impreso).

**Cache-bust**: el token del módulo vive en **cuatro puntos**, no en dos:

| Punto | Token actual |
|---|---|
| `index.html:538` (el `<script>` de la lógica) | `INDUCCIONES-20261127-v24-cards` |
| `index.html:539` (el `<script>` del visor) | `INDUCCIONES-20260915-v21-chart-scope-fix` (tiene el suyo propio) |
| `inducciones-logic.js:11` (`var INDUC_TOKEN`) | `INDUCCIONES-20261127-v24-cards` |
| `inducciones-view.html:1` (el link del CSS) | `INDUCCIONES-20261127-v24-cards` |

Si se tocan la lógica, el visor y el CSS, el token nuevo (por ejemplo
`INDUCCIONES-20261223-v25-auto`) va en los cuatro, y hay que **re-apuntar** (no
borrar, §7.3) los checks que los fijan: `main/test-inducciones-premium-v2.js:31,61,62`,
`main/test-inducciones-pickers.js:359,361,367,369,371`,
`main/test-inducciones-modal-1093.js:20,21` y
`main/test-inducciones-cards-v2.js:238,240,242`.

**EOL y caracteres prohibidos**: el EOL lo fija cada archivo y **no se cambia**:
`inducciones-view.css` es **CRLF**, `inducciones-view.html` es **mixto**,
`inducciones-logic.js`, `inducciones-viewer.js` e `index.js` son **LF**, y los
tests de `main/` son **LF**. Además, el barrido del repo
(`node sgsst-electron-app/main/_barrido-cjk-eol.js`) tiene que dar 0 problemas
(prohibido CJK, cirílico y hangul).

---

## 8. Los pasos (en este orden)

1. **Extraer la sincronización** a `sgsst-electron-app/main/inducciones-sync.js`
   **sin cambiarle el comportamiento** (el botón sigue igual). Ojo: la función
   `refreshExcelPowerQuery` **tiene dos llamadores** —el de Inducciones
   (`main.js:16067`) y el del auto-fill de Convivencia (`main.js:15134`)—, así que
   o se queda en `main.js` y el módulo la importa, o se mueve y `main.js` la
   re-importa. Test de que nada se rompió.
2. **El reloj**: `main/inducciones-programador.js` + `main/inducciones-ultima-sync.js`,
   registrados en `main.js` y expuestos en `preload.js`. El wrapper mapea
   `sincronizar` → `exportar` del reloj (como el 3.2.1).
3. **La empresa**: el módulo **registra la empresa con la que se está trabajando**
   al abrirse (`inducciones:programacion-empresa`), porque sin ella el reloj no
   puede elegir y la corrida sale `SIN_EMPRESA`.
4. **El camino manual**: el clic de `#btn-sync` pasa por
   `inducciones:programacion-correr` (así guarda el resultado por empresa con su
   origen `manual`).
5. **El interruptor de Excel**: que "mostrar Excel" llegue hasta el VBS
   (`excelApp.Visible`), y que **el timeout del refresh salga como error**.
6. **El candado**: la sincronización no se superpone (manual o reloj).
7. **El avance**: `inducciones:progreso` con las 4 fases, y el botón de la topbar
   pintándolo.
8. **El panel**: el engranaje, los 7 días, el chip de hora, "Guardar" (con su
   aviso propio) y "Sincronizar ahora".
9. **La última sincronización**: se guarda por empresa con su error, se restaura
   al reabrir y el banner deja de mentir (o se quita, si el owner no lo quiere).
10. **El test propio**, la batería y el cache-bust (los 4 puntos + los 4 tests
    re-apuntados).
11. **La app real**: verificar con la última sincronización a la vista.
12. **La documentación** (PROMPT/BITACORA/CONTEXT/Historial) y los commits.

---

## 9. Lo que falta probar en la app (cuando se implemente)

1. **"Sincronizar ahora"** desde el panel: tiene que hacer lo mismo que el botón
   de hoy (mismo archivo, mismos registros) **y** dejar registrada la última
   sincronización.
2. **"Guardar"** con días y hora: el botón tiene que mostrar "Próxima: ..." y la
   corrida tiene que ejecutarse a esa hora.
3. **La corrida automática**: con la automatización prendida, al llegar el día y
   la hora, tiene que sincronizar sola, con el avance visible en el botón.
4. **App cerrada a la hora**: al abrirla, la corrida perdida tiene que
   ejecutarse y quedar registrada.
5. **Sin empresa**: el módulo tiene que avisar que no hay empresa con la que
   trabajar (no inventar una).
6. **Sin Excel instalado** (o con el libro abierto): el error real tiene que
   verse, no un "todo bien". **Y si Power Query no baja dentro de los 60 s, tiene
   que verse como error**, no como "Sincronización Completa".
7. **Cerrar y reabrir la app**: el módulo tiene que mostrar cómo terminó la
   última sincronización.

---

## 10. La revisión del plan (qué se corrigió)

El plan pasó por una revisión independiente contra el código (un agente
verificador, sin tocar el repo). Veredicto: **aprobado con ajustes**. Todo lo
que se encontró está confirmado contra el código y ya está aplicado en este
documento:

**Bloqueantes que se corrigieron:**

1. **`refreshExcelPowerQuery` tiene un segundo llamador vivo** (`main.js:15134`,
   el auto-fill de Convivencia con el `.xlsb` del SVE Psicosocial). El paso 1
   del plan ahora dice que la función se queda en `main.js` o se re-importa, y
   el llamador aparece en la tabla del §1.
2. **El cache-bust no está en dos puntos sino en cuatro** (el visor tiene su
   propio token viejo: `INDUCCIONES-20260915-v21-chart-scope-fix`), y **cuatro
   tests fijan el token**: hay que re-apuntar 10 checks, no borrarlos (§7).
3. **`kair-ind-*` ya está ocupado** por el módulo de Indicadores, y su hoja se
   carga global en `index.html:503`. El panel nuevo usa **`ind-auto__*`** bajo
   `.inducciones-container`, como el `ind-dd__*` que ya usa el módulo (§4.6).

**Correcciones de contrato:**

4. La opción del reloj es **`exportar`**, no `sincronizar`: el wrapper de
   Inducciones recibe `sincronizar` y lo pasa a `exportar` del reloj, igual que
   el 3.2.1 pasa `consultar` (§4.3). Si se olvida el mapeo, el reloj cae al
   default `SIN_EXPORTADOR`.
5. El reloj manda **`mostrarVentana`**, no `visible`: el contrato de §4.2 usa
   `mostrarVentana` y lo traduce al argumento del VBS.
6. El `etiquetaModulo` nuevo quedó anotado en la tabla de opciones del §3, para
   que el §6 ("no se cambian las reglas del reloj") siga siendo cierto.
7. El hallazgo del banner se corrigió: el hash **no llega al cargar** (solo
   `get-inducciones-data` lo omite); tras una sincronización sí llega, pero
   `checkForChanges` no se vuelve a llamar.

**Huecos que se cerraron:**

8. **Un timeout del refresh se reportaba como ÉXITO** (el VBS sale con código 0 y
   "SUCCESS" después del `WARNING: Timeout`). Es un defecto que **ya existe** en
   el botón manual de hoy; ahora está en el §5 (riesgo 2) y en el §8 (paso 5) y
   en el §9 (qué probar).
9. **El camino manual no guardaba el resultado**: ahora el clic pasa por
   `inducciones:programacion-correr` (§4.5 y §8, paso 4), así el panel no miente
   y el hash del banner queda al día.
10. **Las reglas de "dos fuentes"** (trampa 516) están en el §4.4: rico/básico,
    `validado`, `inicioTs` y una empresa no pisa a otra.
11. **El panel no puede pisar el estado de la última corrida** (trampa 518):
    "Guardar" con su aviso propio, "Sincronizar ahora" guarda lo visible antes de
    correr (§4.6).
12. **Falta el paso de registrar la empresa** al abrir el módulo, que es de lo
    que depende la decisión 2 (§8, paso 3).
13. **El quinto lector**: `calculateInduccionesStats` (`main.js:16742`) alimenta
    las cards del Dashboard y del Panel por fuera del módulo. Queda como riesgo
    9 con la recomendación de tratarlo en otra ronda (§5 y §6).
14. **El EOL**: `inducciones-view.css` es CRLF, `inducciones-view.html` es mixto,
    el resto LF; y el barrido `node sgsst-electron-app/main/_barrido-cjk-eol.js`
    tiene que dar 0 (§7).
15. **El candado propio**: el `corriendo` del reloj solo cubre sus corridas, así
    que la sincronización necesita uno propio para que no se superpongan dos
    `RefreshAll` sobre el mismo libro (§5, riesgo 6 y §8, paso 6).

**Lo que no se cambió** (el verificador lo confirmó): los nombres
`inducciones-programacion.json`, `inducciones-ultima-sync.json` y los canales
`inducciones:*` no colisionan con nada; y todas las afirmaciones de
comportamiento del plan (el flujo del botón, el banner muerto, el reloj
compartido, el contrato de `exportar`, el mensaje "de la ARL", el `.tmp` +
`rename` y los valores por defecto) **resultaron verdaderas**.

